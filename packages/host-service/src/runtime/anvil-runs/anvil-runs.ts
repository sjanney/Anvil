import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { RunSpec, RunStatus } from "@anvil/core";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { anvilTrainingRuns, type HostDb, projects } from "../../db";
import { readRunArtifacts } from "./artifacts";
import { STOP_GRACE_MS, startRunProcess } from "./local-process";

const LOG_TAIL_CHARS = 64 * 1024;
const LOG_FLUSH_MS = 1000;
const OUTPUT_DRAIN_MS = 500;
const SAVE_RETRY_MS = 5000;
const SUPERVISOR_POLL_MS = 100;

type Run = typeof anvilTrainingRuns.$inferSelect;
type RunProcess = Pick<
	ReturnType<typeof startRunProcess>,
	"stdin" | "stdout" | "stderr"
> & {
	pid?: number;
	on(event: "error", listener: (error: Error) => void): void;
	once(event: "exit" | "close", listener: (code: number | null) => void): void;
};

interface ActiveRun {
	id: string;
	child: RunProcess;
	logTail: string;
	logTruncated: boolean;
	logTimer?: NodeJS.Timeout;
	cancelStatus?: "canceled" | "interrupted";
}

export class AnvilRuns {
	private active: ActiveRun | undefined;
	private ready = false;
	private stopped = false;

	constructor(
		private readonly db: HostDb,
		private readonly outputRoot: string,
		private readonly startProcess: (
			...args: Parameters<typeof startRunProcess>
		) => RunProcess = startRunProcess,
		environmentReady?: Promise<unknown>,
	) {
		this.closeAbandonedRuns("running", "interrupted");
		this.closeAbandonedRuns("canceling", "canceled");
		const previous = this.previousSupervisor();
		if (environmentReady || previous) {
			void this.startWhenReady(environmentReady, previous);
		} else {
			this.ready = true;
			this.advance();
		}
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

	enqueue(projectId: string, spec: RunSpec, id: string = randomUUID()) {
		this.db
			.insert(anvilTrainingRuns)
			.values({
				id,
				projectId,
				spec,
				status: "queued",
				createdAt: Date.now(),
			})
			.onConflictDoNothing()
			.run();
		this.advance();
		return this.find(id);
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

	cancelProject(projectId: string) {
		const unfinished = this.db
			.select({ id: anvilTrainingRuns.id })
			.from(anvilTrainingRuns)
			.where(
				and(
					eq(anvilTrainingRuns.projectId, projectId),
					inArray(anvilTrainingRuns.status, ["queued", "running"]),
				),
			)
			.all();
		for (const { id } of unfinished) this.cancel(id);
	}

	// The supervisor outlives the host, so shutdown does not wait for the trainer.
	async stop() {
		this.stopped = true;
		const active = this.active;
		if (!active) return;
		active.cancelStatus ??= "interrupted";
		clearTimeout(active.logTimer);
		active.child.stdin.end();
		this.finish(active, null);
	}

	private closeAbandonedRuns(from: RunStatus, to: RunStatus) {
		this.db
			.update(anvilTrainingRuns)
			.set({ status: to, finishedAt: Date.now() })
			.where(eq(anvilTrainingRuns.status, from))
			.run();
	}

	private get supervisorPidFile() {
		return join(this.outputRoot, "supervisor.pid");
	}

	private previousSupervisor() {
		try {
			const pid = Number(readFileSync(this.supervisorPidFile, "utf8"));
			return pid > 1 && isAlive(pid) ? pid : undefined;
		} catch {
			return undefined;
		}
	}

	private async startWhenReady(
		environmentReady: Promise<unknown> | undefined,
		previous: number | undefined,
	) {
		await environmentReady?.catch(() => {});
		// The pid can belong to an unrelated process after a reboot, so limit the wait.
		const deadline = Date.now() + STOP_GRACE_MS + OUTPUT_DRAIN_MS;
		while (previous && isAlive(previous) && Date.now() < deadline) {
			await new Promise((resolve) => setTimeout(resolve, SUPERVISOR_POLL_MS));
		}
		this.ready = true;
		this.advance();
	}

	private projectPath(projectId: string) {
		return this.db
			.select({ repoPath: projects.repoPath })
			.from(projects)
			.where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
			.get()?.repoPath;
	}

	private advance() {
		while (this.ready && !this.stopped && !this.active) {
			const next = this.db
				.select()
				.from(anvilTrainingRuns)
				.where(eq(anvilTrainingRuns.status, "queued"))
				.orderBy(asc(anvilTrainingRuns.createdAt), sql`rowid`)
				.limit(1)
				.get();
			if (!next) return;
			try {
				const cwd = this.projectPath(next.projectId);
				if (!cwd)
					throw new Error("The project was removed before the run started.");
				if (!existsSync(cwd))
					throw new Error(`The project folder does not exist: ${cwd}`);
				const outputDir = join(this.outputRoot, next.id);
				mkdirSync(outputDir, { recursive: true, mode: 0o700 });
				this.update(next.id, { status: "running", startedAt: Date.now() });
				this.watch(next.id, this.startProcess(next.spec, cwd, outputDir));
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
		const active: ActiveRun = {
			id,
			child,
			logTail: "",
			logTruncated: false,
		};
		const append = (chunk: string) => {
			if (this.active !== active) return;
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
		child.on("error", (error) => append(`${error.message}\n`));
		if (!child.stdout)
			throw new Error("The operating system could not start the process.");
		child.stdout.setEncoding("utf8").on("data", append);
		child.stderr.setEncoding("utf8").on("data", append);
		child.stdin.on("error", () => {});
		child.once("close", (exitCode) => this.finish(active, exitCode));
		// A detached grandchild can hold the output pipes open after the run ends.
		child.once("exit", (exitCode) => {
			setTimeout(() => this.finish(active, exitCode), OUTPUT_DRAIN_MS).unref();
		});
		this.active = active;
		try {
			if (child.pid) writeFileSync(this.supervisorPidFile, String(child.pid));
		} catch (error) {
			console.warn("[anvil-runs] could not save the supervisor pid:", error);
		}
	}

	private finish(
		active: ActiveRun,
		exitCode: number | null,
		finishedAt = Date.now(),
	) {
		if (this.active !== active) return;
		clearTimeout(active.logTimer);
		try {
			this.update(active.id, {
				status:
					active.cancelStatus ?? (exitCode === 0 ? "succeeded" : "failed"),
				exitCode,
				finishedAt,
				logTail: active.logTail,
				logTruncated: active.logTruncated,
			});
		} catch (error) {
			console.error("[anvil-runs] could not save the run result:", error);
			if (!this.stopped)
				setTimeout(
					() => this.finish(active, exitCode, finishedAt),
					SAVE_RETRY_MS,
				).unref();
			return;
		}
		this.active = undefined;
		this.advance();
	}

	private update(id: string, values: Partial<Run>) {
		this.db
			.update(anvilTrainingRuns)
			.set(values)
			.where(eq(anvilTrainingRuns.id, id))
			.run();
	}
}

function isAlive(pid: number) {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
}
