import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import type {
	RunConfiguration,
	RunProvenance,
	RunSpec,
	RunStatus,
} from "@anvil/core";
import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm";
import {
	anvilRunProposals,
	anvilTrainingRuns,
	type HostDb,
	hostSettings,
	projects,
	workspaces,
} from "../../db";
import { readRunArtifacts, readRunProgress } from "./artifacts";
import { pythonVersion, readTrainingCompute } from "./compute";
import { HubDownloads } from "./hugging-face";
import { LocalPlayground } from "./local-model";
import { startRunProcess } from "./local-process";

const LOG_TAIL_CHARS = 64 * 1024;
const LOG_FLUSH_MS = 1000;

type Run = typeof anvilTrainingRuns.$inferSelect;
type RunProcess = Pick<
	ReturnType<typeof startRunProcess>,
	"stdin" | "stdout" | "stderr"
> & {
	on(event: "error", listener: (error: Error) => void): void;
	once(event: "close", listener: (code: number | null) => void): void;
};

interface ActiveRun {
	id: string;
	child: RunProcess;
	logTail: string;
	logTruncated: boolean;
	logTimer?: NodeJS.Timeout;
	cancelStatus?: "canceled" | "interrupted";
	exited: Promise<void>;
}

export class AnvilRuns {
	readonly modelDownloads = new HubDownloads();
	readonly playground = new LocalPlayground();
	private active: ActiveRun | undefined;
	private stopped = false;
	private computeProbe:
		| { expiresAt: number; result: ReturnType<typeof readTrainingCompute> }
		| undefined;

	constructor(
		private readonly db: HostDb,
		private readonly outputRoot: string,
		private readonly startProcess: (
			...args: Parameters<typeof startRunProcess>
		) => RunProcess = startRunProcess,
	) {
		this.db
			.update(anvilTrainingRuns)
			.set({ status: "interrupted", finishedAt: Date.now() })
			.where(inArray(anvilTrainingRuns.status, ["running", "canceling"]))
			.run();
		this.advance();
	}

	list() {
		return this.db
			.select({
				id: anvilTrainingRuns.id,
				projectId: anvilTrainingRuns.projectId,
				spec: anvilTrainingRuns.spec,
				configuration: anvilTrainingRuns.configuration,
				status: anvilTrainingRuns.status,
				createdAt: anvilTrainingRuns.createdAt,
				startedAt: anvilTrainingRuns.startedAt,
				finishedAt: anvilTrainingRuns.finishedAt,
				exitCode: anvilTrainingRuns.exitCode,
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
		if (run && this.active?.id === id) {
			return {
				...run,
				logTail: this.active.logTail,
				logTruncated: this.active.logTruncated,
			};
		}
		return run;
	}

	hasProject(projectId: string) {
		return Boolean(this.projectPath(projectId));
	}

	enqueue(
		projectId: string,
		spec: RunSpec,
		id: string = randomUUID(),
		options: {
			configuration?: RunConfiguration;
			provenance?: RunProvenance;
		} = {},
	) {
		this.db
			.insert(anvilTrainingRuns)
			.values({
				id,
				projectId,
				spec,
				configuration: options.configuration,
				provenance: options.provenance,
				status: "queued",
				createdAt: Date.now(),
			})
			.onConflictDoNothing()
			.run();
		this.advance();
		return this.find(id);
	}

	compute() {
		const now = Date.now();
		if (!this.computeProbe || this.computeProbe.expiresAt <= now) {
			this.computeProbe = {
				expiresAt: now + 5000,
				result: readTrainingCompute(
					dirname(this.outputRoot),
					this.pythonPath() ?? "python3",
				),
			};
		}
		return this.computeProbe.result;
	}

	pythonPath() {
		return (
			this.db
				.select({ interpreter: hostSettings.trainingPython })
				.from(hostSettings)
				.where(eq(hostSettings.id, 1))
				.get()?.interpreter ?? null
		);
	}

	async setPythonPath(interpreter: string | null) {
		if (interpreter && !(await pythonVersion(interpreter))) return false;
		this.db
			.insert(hostSettings)
			.values({ id: 1, trainingPython: interpreter })
			.onConflictDoUpdate({
				target: hostSettings.id,
				set: { trainingPython: interpreter },
			})
			.run();
		this.computeProbe = undefined;
		return true;
	}

	queue() {
		const counts = this.db
			.select({ status: anvilTrainingRuns.status, total: count() })
			.from(anvilTrainingRuns)
			.where(
				inArray(anvilTrainingRuns.status, ["queued", "running", "canceling"]),
			)
			.groupBy(anvilTrainingRuns.status)
			.all();
		return {
			queued: counts.find(({ status }) => status === "queued")?.total ?? 0,
			active: counts
				.filter(({ status }) => status !== "queued")
				.reduce((sum, entry) => sum + entry.total, 0),
		};
	}

	progress(id: string) {
		return readRunProgress(join(this.outputRoot, id));
	}

	proposals() {
		return this.db
			.select()
			.from(anvilRunProposals)
			.where(eq(anvilRunProposals.status, "pending"))
			.orderBy(desc(anvilRunProposals.createdAt))
			.limit(100)
			.all();
	}

	proposal(id: string) {
		return this.db
			.select()
			.from(anvilRunProposals)
			.where(eq(anvilRunProposals.id, id))
			.get();
	}

	propose(projectId: string, workspaceId: string | undefined, spec: RunSpec) {
		return this.db
			.insert(anvilRunProposals)
			.values({
				id: randomUUID(),
				projectId,
				workspaceId,
				spec,
				status: "pending",
				createdAt: Date.now(),
			})
			.returning()
			.get();
	}

	decline(id: string) {
		this.db
			.update(anvilRunProposals)
			.set({ status: "declined" })
			.where(
				and(
					eq(anvilRunProposals.id, id),
					eq(anvilRunProposals.status, "pending"),
				),
			)
			.run();
		return this.proposal(id);
	}

	async approve(id: string, editedSpec?: RunSpec) {
		const proposal = this.proposal(id);
		if (!proposal || proposal.status !== "pending") return proposal;
		const provenance = await this.provenance(
			proposal.projectId,
			proposal.workspaceId ?? undefined,
		);
		const approved = this.db.transaction((transaction) => {
			const updated = transaction
				.update(anvilRunProposals)
				.set({ status: "approved", ...(editedSpec && { spec: editedSpec }) })
				.where(
					and(
						eq(anvilRunProposals.id, id),
						eq(anvilRunProposals.status, "pending"),
					),
				)
				.returning()
				.get();
			if (updated) {
				transaction
					.insert(anvilTrainingRuns)
					.values({
						id,
						projectId: proposal.projectId,
						spec: updated.spec,
						provenance,
						status: "queued",
						createdAt: Date.now(),
					})
					.run();
			}
			return updated;
		});
		if (approved) this.advance();
		return approved ?? this.proposal(id);
	}

	async artifacts(id: string) {
		const path = join(this.outputRoot, id);
		return { path, ...(await readRunArtifacts(path)) };
	}

	cancel(id: string) {
		const run = this.find(id);
		if (run?.status === "queued") {
			this.update(id, { status: "canceled", finishedAt: Date.now() });
		}
		if (this.active?.id === id && !this.active.cancelStatus) {
			this.active.cancelStatus = "canceled";
			this.update(id, { status: "canceling" });
			this.active.child.stdin.end();
		}
		return this.find(id);
	}

	async stop() {
		this.stopped = true;
		this.modelDownloads.stop();
		const active = this.active;
		if (!active) return;
		active.cancelStatus ??= "interrupted";
		active.child.stdin.end();
		await active.exited;
	}

	workspacePath(projectId: string, workspaceId: string) {
		return this.db
			.select({ path: workspaces.worktreePath })
			.from(workspaces)
			.where(
				and(
					eq(workspaces.id, workspaceId),
					eq(workspaces.projectId, projectId),
					isNull(workspaces.archivedAt),
				),
			)
			.get()?.path;
	}

	async provenance(
		projectId: string,
		workspaceId: string | undefined,
	): Promise<RunProvenance> {
		const cwd = workspaceId
			? this.workspacePath(projectId, workspaceId)
			: this.projectPath(projectId);
		const options = { cwd, timeout: 1000, maxBuffer: 64 * 1024 };
		const execute = promisify(execFile);
		const [head, status] = cwd
			? await Promise.all([
					execute("git", ["rev-parse", "--verify", "HEAD"], options).catch(
						() => null,
					),
					execute(
						"git",
						["status", "--porcelain", "--untracked-files=normal"],
						options,
					).catch(() => null),
				])
			: [null, null];
		return {
			workspaceId: workspaceId ?? null,
			commit: head?.stdout.trim() ?? null,
			dirty: status ? status.stdout.length > 0 : null,
		};
	}

	private projectPath(projectId: string) {
		return this.db
			.select({ repoPath: projects.repoPath })
			.from(projects)
			.where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
			.get()?.repoPath;
	}

	private advance() {
		while (!this.stopped && !this.active) {
			const next = this.db
				.select()
				.from(anvilTrainingRuns)
				.where(eq(anvilTrainingRuns.status, "queued"))
				.orderBy(asc(anvilTrainingRuns.createdAt), asc(anvilTrainingRuns.id))
				.limit(1)
				.get();
			if (!next) return;
			try {
				const workspaceId = next.provenance?.workspaceId ?? null;
				const cwd = workspaceId
					? this.workspacePath(next.projectId, workspaceId)
					: this.projectPath(next.projectId);
				if (!cwd)
					throw new Error(
						"The project or workspace was removed before the run started.",
					);
				const outputDir = join(this.outputRoot, next.id);
				mkdirSync(outputDir, { recursive: true, mode: 0o700 });
				this.update(next.id, {
					status: "running",
					startedAt: Date.now(),
				});
				this.watch(
					next.id,
					this.startProcess(next.spec, cwd, outputDir, next.configuration),
				);
			} catch (error) {
				this.update(next.id, {
					status: "failed",
					logTail: error instanceof Error ? error.message : String(error),
					finishedAt: Date.now(),
				});
			}
		}
	}

	private watch(id: string, child: ActiveRun["child"]) {
		const { promise: exited, resolve } = Promise.withResolvers<void>();
		const active: ActiveRun = {
			id,
			child,
			logTail: "",
			logTruncated: false,
			exited,
		};
		this.active = active;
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
			}, LOG_FLUSH_MS).unref();
		};
		child.stdout.setEncoding("utf8").on("data", append);
		child.stderr.setEncoding("utf8").on("data", append);
		child.stdin.on("error", () => {});
		child.on("error", (error) => append(`${error.message}\n`));
		child.once("close", (exitCode) => {
			clearTimeout(active.logTimer);
			const status: RunStatus =
				active.cancelStatus ?? (exitCode === 0 ? "succeeded" : "failed");
			this.update(id, {
				status,
				exitCode,
				finishedAt: Date.now(),
				logTail: active.logTail,
				logTruncated: active.logTruncated,
			});
			this.active = undefined;
			resolve();
			this.advance();
		});
	}

	private update(id: string, values: Partial<Run>) {
		this.db
			.update(anvilTrainingRuns)
			.set(values)
			.where(eq(anvilTrainingRuns.id, id))
			.run();
	}
}
