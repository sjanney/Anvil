import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { metricChange, type RunSpec, type RunStatus } from "@anvil/core";
import { and, asc, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import {
	anvilRunEvents,
	anvilTrainingRuns,
	type HostDb,
	projects,
} from "../../db";
import { checkpointPath, readRunArtifacts, readRunMetrics } from "./artifacts";
import { discoverGpus, type GpuLease, reserveGpus, wantsGpu } from "./gpu";
import { startRunProcess } from "./local-process";
import { type EventInsert, trainingEvents } from "./run-events";

const LOG_TAIL_CHARS = 64 * 1024;
const GPU_RETRY_MS = 2000;

type Run = typeof anvilTrainingRuns.$inferSelect;
type RunProcess = Pick<
	ReturnType<typeof startRunProcess>,
	"stdin" | "stdout" | "stderr"
> & {
	on(event: "error", listener: (error: Error) => void): void;
	once(event: "close", listener: (code: number | null) => void): void;
};

interface ActiveRun {
	child: RunProcess;
	closing: boolean;
	logTail: string;
	logTruncated: boolean;
	logTimer?: NodeJS.Timeout;
	cancelStatus?: "canceled" | "interrupted" | "failed";
	exited: Promise<void>;
}

interface RunOptions {
	startProcess?: (...args: Parameters<typeof startRunProcess>) => RunProcess;
	discoverGpus?: typeof discoverGpus;
	reserveGpus?: typeof reserveGpus;
	notify?: (event: EventInsert, name: string) => Promise<unknown>;
}

export class RunInputError extends Error {
	constructor(
		message: string,
		readonly code: "NOT_FOUND" | "PRECONDITION_FAILED" | "CONFLICT",
	) {
		super(message);
	}
}

function isPending(run: Run) {
	return (
		run.status === "queued" ||
		run.status === "running" ||
		run.status === "canceling"
	);
}

export class AnvilRuns {
	private readonly active = new Map<string, ActiveRun>();
	private stopped = false;
	private requested = false;
	private scheduling?: Promise<void>;
	private retry?: NodeJS.Timeout;

	constructor(
		private readonly db: HostDb,
		private readonly outputRoot: string,
		private readonly options: RunOptions = {},
	) {
		const interrupted = this.db
			.select()
			.from(anvilTrainingRuns)
			.where(inArray(anvilTrainingRuns.status, ["running", "canceling"]))
			.all();
		for (const run of interrupted) this.finish(run, "interrupted");
		this.advance();
	}

	list() {
		return this.db
			.select({
				id: anvilTrainingRuns.id,
				projectId: anvilTrainingRuns.projectId,
				spec: anvilTrainingRuns.spec,
				status: anvilTrainingRuns.status,
				createdAt: anvilTrainingRuns.createdAt,
				startedAt: anvilTrainingRuns.startedAt,
				finishedAt: anvilTrainingRuns.finishedAt,
				exitCode: anvilTrainingRuns.exitCode,
				assignedGpuIds: anvilTrainingRuns.assignedGpuIds,
			})
			.from(anvilTrainingRuns)
			.orderBy(desc(anvilTrainingRuns.createdAt), desc(anvilTrainingRuns.id))
			.limit(100)
			.all();
	}

	find(id: string): Run | undefined {
		const run = this.db
			.select()
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.id, id))
			.get();
		const active = this.active.get(id);
		return run && active
			? { ...run, logTail: active.logTail, logTruncated: active.logTruncated }
			: run;
	}

	private requireRun(id: string) {
		const run = this.find(id);
		if (!run) throw new RunInputError("Training run not found.", "NOT_FOUND");
		return run;
	}

	events(after: number | undefined, limit: number) {
		return this.db
			.select({
				id: anvilRunEvents.id,
				runId: anvilRunEvents.runId,
				kind: anvilRunEvents.kind,
				createdAt: anvilRunEvents.createdAt,
				regression: anvilRunEvents.regression,
				name: sql<string>`json_extract(${anvilTrainingRuns.spec}, '$.name')`,
			})
			.from(anvilRunEvents)
			.innerJoin(
				anvilTrainingRuns,
				eq(anvilTrainingRuns.id, anvilRunEvents.runId),
			)
			.where(after === undefined ? undefined : gt(anvilRunEvents.id, after))
			.orderBy(
				after === undefined ? desc(anvilRunEvents.id) : asc(anvilRunEvents.id),
			)
			.limit(limit)
			.all();
	}

	devices() {
		return (this.options.discoverGpus ?? discoverGpus)();
	}

	async compare(baselineId: string, candidateId: string) {
		const baseline = this.requireRun(baselineId);
		const candidate = this.requireRun(candidateId);
		if (baseline.projectId !== candidate.projectId) {
			throw new RunInputError(
				"Choose runs from the same project.",
				"PRECONDITION_FAILED",
			);
		}
		const [before, after] = await Promise.all([
			this.successMetrics(baseline),
			this.successMetrics(candidate),
		]);
		if (!before || !after) {
			throw new RunInputError(
				"Choose two completed runs with evaluation metrics.",
				"PRECONDITION_FAILED",
			);
		}
		return {
			baselineId,
			candidateId,
			metrics: Object.entries(before).flatMap(([key, value]) => {
				const candidateValue = Object.hasOwn(after, key)
					? after[key]
					: undefined;
				return candidateValue === undefined
					? []
					: [metricChange(key, value, candidateValue)];
			}),
			baselineOnly: Object.entries(before).filter(
				([key]) => !Object.hasOwn(after, key),
			),
			candidateOnly: Object.entries(after).filter(
				([key]) => !Object.hasOwn(before, key),
			),
		};
	}

	async enqueue(projectId: string, spec: RunSpec, id: string = randomUUID()) {
		return this.insert(projectId, spec, id);
	}

	async resume(
		sourceId: string,
		checkpoint: string,
		id: string = randomUUID(),
	) {
		const source = this.requireRun(sourceId);
		if (
			isPending(source) ||
			!(await this.resolveCheckpoint(sourceId, checkpoint))
		) {
			throw new RunInputError(
				"Choose an available checkpoint from a finished run.",
				"PRECONDITION_FAILED",
			);
		}
		return this.insert(source.projectId, source.spec, id, {
			resumedFromId: source.id,
			resumeCheckpoint: checkpoint,
		});
	}

	private async insert(
		projectId: string,
		spec: RunSpec,
		id: string,
		origin?: { resumedFromId: string; resumeCheckpoint: string },
	) {
		if (this.stopped || !this.projectPath(projectId)) {
			throw new RunInputError(
				"The project is unavailable on this host.",
				"PRECONDITION_FAILED",
			);
		}
		let baselineMetric: number | null = null;
		if (spec.regression) {
			const baseline = this.requireRun(spec.regression.baselineRunId);
			const metrics =
				baseline.projectId === projectId
					? await this.successMetrics(baseline)
					: null;
			if (!metrics || !Object.hasOwn(metrics, spec.regression.metric)) {
				throw new RunInputError(
					"The completed baseline run does not contain that metric for this project.",
					"PRECONDITION_FAILED",
				);
			}
			baselineMetric = metrics[spec.regression.metric] as number;
		}
		this.db
			.insert(anvilTrainingRuns)
			.values({
				id,
				projectId,
				spec,
				status: "queued",
				createdAt: Date.now(),
				baselineMetric,
				...origin,
			})
			.onConflictDoNothing()
			.run();
		const run = this.requireRun(id);
		if (
			run.projectId !== projectId ||
			run.resumedFromId !== (origin?.resumedFromId ?? null) ||
			run.resumeCheckpoint !== (origin?.resumeCheckpoint ?? null) ||
			JSON.stringify(run.spec) !== JSON.stringify(spec)
		) {
			throw new RunInputError(
				"That run ID already belongs to a different launch.",
				"CONFLICT",
			);
		}
		await this.advance();
		return this.requireRun(id);
	}

	async artifacts(id: string) {
		const path = join(this.outputRoot, id);
		const artifacts = await readRunArtifacts(path);
		const run = this.find(id);
		return { path, ...artifacts, metrics: run?.metrics ?? artifacts.metrics };
	}

	cancel(id: string) {
		const run = this.requireRun(id);
		const active = this.active.get(id);
		if (run.status === "queued") this.finish(run, "canceled");
		if (active && !active.cancelStatus && !active.closing) {
			active.cancelStatus = "canceled";
			this.update(id, { status: "canceling" });
			active.child.stdin.end();
		}
		this.advance();
		return this.requireRun(id);
	}

	async stop() {
		this.stopped = true;
		clearTimeout(this.retry);
		await this.scheduling;
		await Promise.all(
			[...this.active.values()].map(async (active) => {
				if (!active.closing) {
					active.cancelStatus ??= "interrupted";
					active.child.stdin.end();
				}
				await active.exited;
			}),
		);
	}

	private projectPath(projectId: string) {
		return this.db
			.select({ repoPath: projects.repoPath })
			.from(projects)
			.where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
			.get()?.repoPath;
	}

	private resolveCheckpoint(runId: string, name: string) {
		return checkpointPath(join(this.outputRoot, runId), name);
	}

	private async successMetrics(run: Run) {
		if (run.status !== "succeeded") return null;
		return run.metrics ?? readRunMetrics(join(this.outputRoot, run.id));
	}

	private advance() {
		if (this.stopped) return;
		this.requested = true;
		this.scheduling ??= this.drain()
			.catch((error) => {
				console.error("[anvil-runs] Could not schedule training:", error);
			})
			.finally(() => {
				this.scheduling = undefined;
				if (this.requested) this.advance();
			});
		return this.scheduling;
	}

	private async drain() {
		while (this.requested && !this.stopped) {
			this.requested = false;
			await this.schedule();
		}
	}

	private async schedule() {
		const queued = this.db
			.select()
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.status, "queued"))
			.orderBy(asc(anvilTrainingRuns.createdAt), sql`rowid`)
			.all();
		let cpuBusy = [...this.active.keys()].some((id) => {
			const run = this.find(id);
			return run && !wantsGpu(run.spec);
		});
		let gpuBlocked = false;
		let inventory: Awaited<ReturnType<typeof discoverGpus>> | undefined;
		for (const run of queued) {
			if (this.stopped) return;
			if (this.find(run.id)?.status !== "queued") continue;
			const gpu = wantsGpu(run.spec);
			if (gpu ? gpuBlocked : cpuBusy) continue;
			let lease: GpuLease | null = null;
			try {
				if (gpu) {
					inventory ??= await this.devices();
					if (this.stopped || this.find(run.id)?.status !== "queued") continue;
					lease = await (this.options.reserveGpus ?? reserveGpus)(
						run.spec,
						inventory,
					);
					if (!lease) {
						gpuBlocked = true;
						continue;
					}
				}
				const cwd = this.projectPath(run.projectId);
				if (!cwd)
					throw new Error("The project was removed before the run started.");
				const checkpoint =
					run.resumedFromId && run.resumeCheckpoint
						? await this.resolveCheckpoint(
								run.resumedFromId,
								run.resumeCheckpoint,
							)
						: null;
				if (run.resumedFromId && !checkpoint)
					throw new Error("The resume checkpoint is no longer available.");
				const outputDir = join(this.outputRoot, run.id);
				await mkdir(outputDir, { recursive: true, mode: 0o700 });
				if (this.stopped || this.find(run.id)?.status !== "queued") continue;
				if (lease?.compromised.aborted)
					throw new Error("The GPU reservation was lost before launch.");
				const devices = lease?.devices ?? [];
				this.update(run.id, {
					status: "running",
					startedAt: Date.now(),
					assignedGpuIds: devices.map((device) => device.index),
				});
				const child = (this.options.startProcess ?? startRunProcess)(
					run.spec,
					cwd,
					outputDir,
					devices.map((device) => device.uuid),
					checkpoint,
				);
				this.watch(run, child, lease);
				lease = null;
				if (!gpu) cpuBusy = true;
			} catch (error) {
				if (this.find(run.id)?.status !== "canceled") {
					this.finish(run, "failed", {
						logTail: error instanceof Error ? error.message : String(error),
					});
				}
			} finally {
				await lease?.release();
			}
		}
		if (gpuBlocked && !this.stopped && !this.retry) {
			this.retry = setTimeout(() => {
				this.retry = undefined;
				this.advance();
			}, GPU_RETRY_MS).unref();
		}
	}

	private watch(run: Run, child: RunProcess, lease: GpuLease | null) {
		const id = run.id;
		const { promise: exited, resolve } = Promise.withResolvers<void>();
		const active: ActiveRun = {
			child,
			closing: false,
			logTail: "",
			logTruncated: false,
			exited,
		};
		this.active.set(id, active);
		const append = (chunk: string) => {
			active.logTail += chunk;
			if (active.logTail.length > LOG_TAIL_CHARS) {
				active.logTail = active.logTail.slice(-LOG_TAIL_CHARS);
				active.logTruncated = true;
			}
			active.logTimer ??= setTimeout(() => {
				active.logTimer = undefined;
				this.update(id, {
					logTail: active.logTail,
					logTruncated: active.logTruncated,
				});
			}, 1000).unref();
		};
		const lostLease = () => {
			if (active.cancelStatus || active.closing) return;
			active.cancelStatus = "failed";
			append("\nGPU reservation was lost. Stopping the run.\n");
			child.stdin.end();
		};
		lease?.compromised.addEventListener("abort", lostLease, { once: true });
		child.stdout.setEncoding("utf8").on("data", append);
		child.stderr.setEncoding("utf8").on("data", append);
		child.stdin.on("error", () => {});
		child.on("error", (error) => append(`${error.message}\n`));
		child.once("close", (exitCode) => {
			active.closing = true;
			clearTimeout(active.logTimer);
			lease?.compromised.removeEventListener("abort", lostLease);
			const status =
				active.cancelStatus ?? (exitCode === 0 ? "succeeded" : "failed");
			const complete = async () => {
				const metrics =
					status === "succeeded"
						? ((await readRunMetrics(join(this.outputRoot, id))) ?? {})
						: null;
				this.finish(run, status, {
					exitCode,
					metrics,
					logTail: active.logTail,
					logTruncated: active.logTruncated,
				});
			};
			void complete()
				.catch((error) =>
					console.error("[anvil-runs] Could not record result:", error),
				)
				.finally(async () => {
					await lease?.release();
					this.active.delete(id);
					resolve();
					this.advance();
				});
		});
	}

	private finish(run: Run, status: RunStatus, values: Partial<Run> = {}) {
		const finishedAt = Date.now();
		const events = trainingEvents(
			run,
			status,
			finishedAt,
			values.metrics ?? null,
		);
		this.db.transaction((tx) => {
			tx.update(anvilTrainingRuns)
				.set({ ...values, status, finishedAt })
				.where(eq(anvilTrainingRuns.id, run.id))
				.run();
			if (events.length)
				tx.insert(anvilRunEvents).values(events).onConflictDoNothing().run();
		});
		for (const event of events) {
			if (run.spec.notifyOn?.includes(event.kind)) {
				void this.options
					.notify?.(event, run.spec.name)
					.catch((error) =>
						console.warn("[anvil-runs] Notification failed:", error),
					);
			}
		}
	}

	private update(id: string, values: Partial<Run>) {
		this.db
			.update(anvilTrainingRuns)
			.set(values)
			.where(eq(anvilTrainingRuns.id, id))
			.run();
	}
}
