import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { RunSpec, RunStatus } from "@anvil/core";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { anvilTrainingRuns, type HostDb, projects } from "../../db";
import { readRunArtifacts } from "./artifacts";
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
	private active: ActiveRun | undefined;
	private stopped = false;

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

	async stop() {
		this.stopped = true;
		const active = this.active;
		if (!active) return;
		active.cancelStatus ??= "interrupted";
		active.child.stdin.end();
		await active.exited;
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
				const cwd = this.projectPath(next.projectId);
				if (!cwd)
					throw new Error("The project was removed before the run started.");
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
