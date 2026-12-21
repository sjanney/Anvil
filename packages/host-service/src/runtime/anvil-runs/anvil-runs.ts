import { randomUUID } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	statfsSync,
	writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
	DEFAULT_TRAINING_LIMITS,
	type RunConfiguration,
	type RunProvenance,
	type RunSpec,
	type RunStatus,
	type RunStopReason,
	type TrainingLimits,
} from "@anvil/core";
import {
	and,
	asc,
	count,
	desc,
	eq,
	getTableColumns,
	inArray,
	isNotNull,
	isNull,
	sql,
} from "drizzle-orm";
import {
	anvilRunProposals,
	anvilTrainingRuns,
	type HostDb,
	hostSettings,
	projects,
	workspaces,
} from "../../db";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import { readRunArtifacts, readRunMetrics, readRunProgress } from "./artifacts";
import { pythonVersion, readTrainingCompute } from "./compute";
import {
	AnvilExperiments,
	assertExperimentAccepts,
	experimentBudget,
} from "./experiments";
import { HubDownloads } from "./hugging-face";
import { LocalPlayground } from "./local-model";
import { STOP_GRACE_MS, startRunProcess } from "./local-process";
import type { FinishedRun } from "./notify-agent";
import {
	extractSnapshot,
	findDifferences,
	fingerprintData,
	readCode,
	readEnvironment,
} from "./reproducibility";
import { TrainingError } from "./training-error";
import {
	findDivergence,
	findStopReason,
	readRunActivity,
	readTrainingLosses,
} from "./watchdog";

const LOG_TAIL_CHARS = 64 * 1024;
const LOG_FLUSH_MS = 1000;
const OUTPUT_DRAIN_MS = 500;
const SAVE_RETRY_MS = 5000;
const SUPERVISOR_POLL_MS = 100;
const WATCHDOG_MS = 15_000;
const DISK_RETRY_MS = 60_000;
const QUEUE_WAIT_MS = 1000;
const MINUTE_MS = 60_000;
const GIB = 1024 ** 3;

const { notify: _runNotify, ...runColumns } =
	getTableColumns(anvilTrainingRuns);
const { notify: _proposalNotify, ...proposalColumns } =
	getTableColumns(anvilRunProposals);

type StoredRun = typeof anvilTrainingRuns.$inferSelect;
type Run = Omit<StoredRun, "notify">;

export interface RunLinks {
	parentRunId?: string;
	experimentId?: string;
	hypothesis?: string;
	/** The agent to wake when the run ends. */
	notify?: TerminalAgentBinding;
}

interface RunOptions extends RunLinks {
	configuration?: RunConfiguration;
	provenance?: RunProvenance;
}

export interface AnvilRunsDependencies {
	freeDiskBytes?: (path: string) => number | null;
	watchdogMs?: number;
	notifyAgent?: (
		agent: TerminalAgentBinding,
		run: FinishedRun,
	) => Promise<unknown>;
}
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
	cancelStatus?: "canceled" | "interrupted" | "failed";
	watchTimer?: NodeJS.Timeout;
	lastTick: number;
	/** Leaves out the time that the machine slept. */
	activeMs: number;
	idleMs: number;
	activity: string;
	hadOutput: boolean;
	firstLoss?: number;
}

export class AnvilRuns {
	readonly modelDownloads = new HubDownloads();
	readonly playground = new LocalPlayground();
	readonly experiments: AnvilExperiments;
	private readonly recording = new Map<string, Promise<void>>();
	private diskRetry: NodeJS.Timeout | undefined;
	private active: ActiveRun | undefined;
	private readonly finishedMetrics = new Map<string, Record<string, number>>();
	private ready = false;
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
		environmentReady?: Promise<unknown>,
		private readonly dependencies: AnvilRunsDependencies = {},
	) {
		this.experiments = new AnvilExperiments(db, outputRoot, (id) =>
			this.cancel(id),
		);
		this.closeAbandonedRuns("running", "interrupted");
		this.closeAbandonedRuns("canceling", "failed", true);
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
				configuration: anvilTrainingRuns.configuration,
				status: anvilTrainingRuns.status,
				createdAt: anvilTrainingRuns.createdAt,
				startedAt: anvilTrainingRuns.startedAt,
				finishedAt: anvilTrainingRuns.finishedAt,
				exitCode: anvilTrainingRuns.exitCode,
				stopReason: anvilTrainingRuns.stopReason,
				parentRunId: anvilTrainingRuns.parentRunId,
				experimentId: anvilTrainingRuns.experimentId,
			})
			.from(anvilTrainingRuns)
			.orderBy(desc(anvilTrainingRuns.createdAt), desc(anvilTrainingRuns.id))
			.limit(100)
			.all();
	}

	async listWithMetrics() {
		return Promise.all(
			this.list().map(async (run) => ({
				...run,
				metrics: await this.metrics(run.id, run.finishedAt !== null),
			})),
		);
	}

	private async metrics(id: string, finished: boolean) {
		const known = this.finishedMetrics.get(id);
		if (known) return known;
		const metrics = await readRunMetrics(join(this.outputRoot, id));
		if (finished && metrics) this.finishedMetrics.set(id, metrics);
		return metrics;
	}

	find(id: string): Run | undefined {
		const run = this.db
			.select(runColumns)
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
		options: RunOptions = {},
	) {
		if (this.find(id)) return this.find(id);
		this.assertAccepts(projectId, options.experimentId);
		this.db
			.insert(anvilTrainingRuns)
			.values({
				id,
				projectId,
				spec,
				...options,
				status: "queued",
				createdAt: Date.now(),
			})
			.run();
		this.advance();
		return this.find(id);
	}

	async launch(
		projectId: string,
		workspaceId: string | undefined,
		spec: RunSpec,
		{ id = randomUUID(), ...options }: RunOptions & { id?: string } = {},
	) {
		if (this.find(id)) return this.find(id);
		this.assertAccepts(projectId, options.experimentId);
		if (spec.resume) await this.assertResumable(spec.resume);
		return this.enqueue(projectId, spec, id, {
			...options,
			provenance: await this.provenance(projectId, workspaceId, id),
		});
	}

	/** Runs the same spec again, with the live code or with the saved snapshot. */
	async rerun(
		id: string,
		{
			seed,
			name,
			exact = false,
			...links
		}: RunLinks & { seed?: number; name?: string; exact?: boolean } = {},
	) {
		await this.recording.get(id);
		const original = this.require(id);
		const spec: RunSpec = {
			...original.spec,
			...(seed !== undefined && { seed }),
			...(name && { name }),
		};
		const { cwd, workspaceId } = this.checkout(original);
		const options = this.inherit(original, links);
		this.assertAccepts(original.projectId, options.experimentId);
		if (spec.resume) await this.assertResumable(spec.resume);
		const recorded = original.provenance;
		const differences = await findDifferences(spec, recorded ?? {}, cwd);
		if (!exact) {
			const run = await this.launch(
				original.projectId,
				workspaceId,
				spec,
				options,
			);
			return { run, differences };
		}
		if (!recorded?.snapshot)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Anvil has no code snapshot for this run. Run it again with the current code.",
			);
		const newId = randomUUID();
		await extractSnapshot(cwd, recorded.snapshot, join(this.outputRoot, newId));
		const run = this.enqueue(original.projectId, spec, newId, {
			...options,
			provenance: {
				workspaceId: workspaceId ?? null,
				commit: recorded.commit,
				dirty: recorded.dirty,
				tree: recorded.tree,
				snapshot: recorded.snapshot,
				exact: true,
			},
		});
		return { run, differences: { ...differences, code: false } };
	}

	/** Starts a new run that continues from a checkpoint of an ended run. */
	async resume(
		id: string,
		{
			checkpoint,
			name,
			maxMinutes,
			...links
		}: RunLinks & {
			checkpoint?: string;
			name?: string;
			maxMinutes?: number;
		} = {},
	) {
		const original = this.require(id);
		const newest = (await this.progress(id)).checkpoints
			.filter((entry) => !/^\.|\.(tmp|partial)$/.test(entry.name))
			.sort((a, b) => b.updatedAt - a.updatedAt)[0]?.name;
		const chosen = checkpoint ?? newest;
		if (!chosen)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"This run did not save a checkpoint.",
			);
		return this.launch(
			original.projectId,
			this.checkout(original).workspaceId,
			{
				...original.spec,
				name: name ?? original.spec.name,
				resume: { runId: id, checkpoint: chosen },
				...(maxMinutes && {
					limits: { ...original.spec.limits, maxMinutes },
				}),
			},
			this.inherit(original, links),
		);
	}

	note(id: string, notes: { hypothesis?: string; conclusion?: string }) {
		this.require(id);
		if (Object.values(notes).some((value) => value !== undefined))
			this.update(id, notes);
		return this.require(id);
	}

	limits(): TrainingLimits {
		const saved = this.db
			.select({ limits: hostSettings.trainingLimits })
			.from(hostSettings)
			.where(eq(hostSettings.id, 1))
			.get()?.limits;
		return { ...DEFAULT_TRAINING_LIMITS, ...saved };
	}

	setLimits(changes: Partial<TrainingLimits>) {
		const trainingLimits = { ...this.limits(), ...changes };
		this.db
			.insert(hostSettings)
			.values({ id: 1, trainingLimits })
			.onConflictDoUpdate({
				target: hostSettings.id,
				set: { trainingLimits },
			})
			.run();
		this.advance();
		return this.limits();
	}

	private require(id: string): Run {
		const run = this.find(id);
		if (!run) throw new TrainingError("NOT_FOUND", "Training run not found.");
		return run;
	}

	private assertAccepts(projectId: string, experimentId: string | undefined) {
		const { maxQueuedRuns } = this.limits();
		if (this.queue().queued >= maxQueuedRuns)
			throw new TrainingError(
				"TOO_MANY_REQUESTS",
				`The queue already holds ${maxQueuedRuns} runs, the limit on this host. Wait for a run to finish.`,
			);
		if (experimentId) assertExperimentAccepts(this.db, experimentId, projectId);
	}

	private async assertResumable({
		runId,
		checkpoint,
	}: NonNullable<RunSpec["resume"]>) {
		if (["queued", "running", "canceling"].includes(this.require(runId).status))
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Wait for the run to end before you resume it.",
			);
		const { checkpoints } = await this.progress(runId);
		if (!checkpoints.some(({ name }) => name === checkpoint))
			throw new TrainingError("NOT_FOUND", "The checkpoint does not exist.");
	}

	private checkout(run: Run) {
		const workspaceId = run.provenance?.workspaceId ?? undefined;
		const workspace =
			workspaceId && this.workspacePath(run.projectId, workspaceId);
		if (workspace) return { cwd: workspace, workspaceId };
		const cwd = this.projectPath(run.projectId);
		if (!cwd)
			throw new TrainingError(
				"NOT_FOUND",
				"The project of this run is unavailable on this host.",
			);
		return { cwd, workspaceId: undefined };
	}

	/** Repeats and resumed runs stay in the experiment while it is active. */
	private inherit(original: Run, links: RunLinks): RunOptions {
		const experimentId =
			links.experimentId ??
			(original.experimentId &&
			experimentBudget(this.db, original.experimentId).active
				? original.experimentId
				: undefined);
		return {
			...links,
			experimentId,
			parentRunId: original.id,
			configuration: original.configuration ?? undefined,
		};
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
			blocked: this.diskRetry ? ("disk_low" as const) : null,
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
			.select(proposalColumns)
			.from(anvilRunProposals)
			.where(eq(anvilRunProposals.status, "pending"))
			.orderBy(desc(anvilRunProposals.createdAt))
			.limit(100)
			.all();
	}

	proposal(id: string) {
		return this.db
			.select(proposalColumns)
			.from(anvilRunProposals)
			.where(eq(anvilRunProposals.id, id))
			.get();
	}

	propose(
		projectId: string,
		workspaceId: string | undefined,
		spec: RunSpec,
		notify?: TerminalAgentBinding,
	) {
		return this.db
			.insert(anvilRunProposals)
			.values({
				id: randomUUID(),
				projectId,
				workspaceId,
				spec,
				notify,
				status: "pending",
				createdAt: Date.now(),
			})
			.returning(proposalColumns)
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
		this.assertAccepts(proposal.projectId, undefined);
		const spec = editedSpec ?? proposal.spec;
		if (spec.resume) await this.assertResumable(spec.resume);
		const provenance = await this.provenance(
			proposal.projectId,
			proposal.workspaceId ?? undefined,
			id,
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
						notify: updated.notify,
						status: "queued",
						createdAt: Date.now(),
					})
					.run();
			}
			return updated;
		});
		if (approved) this.advance();
		return this.proposal(id);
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
		this.experiments.stopProject(projectId);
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
		this.db
			.update(anvilRunProposals)
			.set({ status: "declined" })
			.where(
				and(
					eq(anvilRunProposals.projectId, projectId),
					eq(anvilRunProposals.status, "pending"),
				),
			)
			.run();
	}

	// The supervisor outlives the host, so shutdown does not wait for the trainer.
	async stop() {
		this.stopped = true;
		this.modelDownloads.stop();
		clearTimeout(this.diskRetry);
		const active = this.active;
		if (!active) return;
		active.cancelStatus ??= "interrupted";
		clearTimeout(active.logTimer);
		active.child.stdin.end();
		this.finish(active, null);
	}

	private closeAbandonedRuns(
		from: RunStatus,
		to: RunStatus,
		stoppedByAnvil = false,
	) {
		this.db
			.update(anvilTrainingRuns)
			.set({ status: to, finishedAt: Date.now() })
			.where(
				and(
					eq(anvilTrainingRuns.status, from),
					stoppedByAnvil ? isNotNull(anvilTrainingRuns.stopReason) : undefined,
				),
			)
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
		runId: string,
	): Promise<RunProvenance> {
		const cwd = workspaceId
			? this.workspacePath(projectId, workspaceId)
			: this.projectPath(projectId);
		return {
			workspaceId: workspaceId ?? null,
			...(cwd
				? await readCode(cwd, runId)
				: { commit: null, dirty: null, tree: null, snapshot: null }),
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
		while (this.ready && !this.stopped && !this.active) {
			const next = this.db
				.select()
				.from(anvilTrainingRuns)
				.where(eq(anvilTrainingRuns.status, "queued"))
				.orderBy(asc(anvilTrainingRuns.createdAt), sql`rowid`)
				.limit(1)
				.get();
			clearTimeout(this.diskRetry);
			this.diskRetry = undefined;
			if (!next) return;
			const free = this.freeDiskBytes();
			if (free !== null && free < this.limits().minFreeDiskGiB * GIB) {
				this.diskRetry = setTimeout(() => this.advance(), DISK_RETRY_MS);
				this.diskRetry.unref();
				return;
			}
			try {
				const budgetMs = next.experimentId
					? experimentBudget(this.db, next.experimentId).msLeft
					: Number.POSITIVE_INFINITY;
				if (budgetMs <= 0) {
					this.update(next.id, { stopReason: "budget" });
					throw new Error("The experiment has no time left.");
				}
				const workspaceId = next.provenance?.workspaceId ?? null;
				const cwd = workspaceId
					? this.workspacePath(next.projectId, workspaceId)
					: this.projectPath(next.projectId);
				if (!cwd)
					throw new Error(
						"The project or workspace was removed before the run started.",
					);
				if (!existsSync(cwd))
					throw new Error(`The project folder does not exist: ${cwd}`);
				const outputDir = join(this.outputRoot, next.id);
				const source = next.provenance?.exact ? join(outputDir, "source") : cwd;
				if (!existsSync(source))
					throw new Error("The code snapshot of this run is missing.");
				mkdirSync(outputDir, { recursive: true, mode: 0o700 });
				this.update(next.id, {
					status: "running",
					startedAt: Date.now(),
				});
				// A virtual environment is not in the snapshot, so find it in the checkout.
				const command =
					next.provenance?.exact && next.spec.command.includes("/")
						? resolve(cwd, next.spec.command)
						: next.spec.command;
				const child = this.startProcess(
					{ ...next.spec, command },
					source,
					outputDir,
					next.configuration,
					{
						ANVIL_PROJECT_DIR: cwd,
						...(next.spec.resume && {
							ANVIL_RESUME_FROM: join(
								this.outputRoot,
								next.spec.resume.runId,
								"checkpoints",
								next.spec.resume.checkpoint,
							),
						}),
					},
				);
				this.watch(next, child, budgetMs);
				const recorded = this.recordStart(next, cwd)
					.catch((error) =>
						console.warn(
							"[anvil-runs] could not record the run inputs:",
							error,
						),
					)
					.finally(() => this.recording.delete(next.id));
				this.recording.set(next.id, recorded);
			} catch (error) {
				this.update(next.id, {
					status: "failed",
					logTail: error instanceof Error ? error.message : String(error),
					finishedAt: Date.now(),
				});
				this.notify(next.id, "failed");
			}
		}
	}

	private freeDiskBytes() {
		const read = this.dependencies.freeDiskBytes ?? readFreeDiskBytes;
		return read(dirname(this.outputRoot));
	}

	private async recordStart(run: StoredRun, cwd: string) {
		if (!run.provenance) return;
		const { exact, tree } = run.provenance;
		// Code can change while the run waits. Record the code that the run used.
		const waited = Date.now() - run.createdAt > QUEUE_WAIT_MS;
		const [environment, data, code] = await Promise.all([
			readEnvironment(run.spec.command, cwd),
			fingerprintData(run.spec.data ?? [], cwd),
			waited && !exact ? readCode(cwd, run.id) : null,
		]);
		if (this.stopped) return;
		this.update(run.id, {
			provenance: {
				...run.provenance,
				...(code && { ...code, changedSinceLaunch: code.tree !== tree }),
				environment,
				data,
			},
		});
	}

	private watch(
		{ id, spec }: StoredRun,
		child: ActiveRun["child"],
		budgetMs: number,
	) {
		const active: ActiveRun = {
			id,
			child,
			logTail: "",
			logTruncated: false,
			lastTick: Date.now(),
			activeMs: 0,
			idleMs: 0,
			activity: "",
			hadOutput: false,
		};
		const append = (chunk: string) => {
			if (this.active !== active) return;
			active.hadOutput = true;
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
		this.scheduleWatchdog(active, spec, budgetMs);
		try {
			if (child.pid) writeFileSync(this.supervisorPidFile, String(child.pid));
		} catch (error) {
			console.warn("[anvil-runs] could not save the supervisor pid:", error);
		}
	}

	private get watchdogMs() {
		return this.dependencies.watchdogMs ?? WATCHDOG_MS;
	}

	private scheduleWatchdog(active: ActiveRun, spec: RunSpec, budgetMs: number) {
		active.watchTimer = setTimeout(() => {
			void this.inspect(active, spec, budgetMs)
				.catch((error) =>
					console.error("[anvil-runs] could not check the run:", error),
				)
				.finally(() => {
					if (this.active === active && !active.cancelStatus)
						this.scheduleWatchdog(active, spec, budgetMs);
				});
		}, this.watchdogMs).unref();
	}

	private countTime(active: ActiveRun) {
		const now = Date.now();
		const elapsed = Math.max(
			0,
			Math.min(now - active.lastTick, this.watchdogMs * 2),
		);
		active.lastTick = now;
		active.activeMs += elapsed;
		return elapsed;
	}

	private async inspect(active: ActiveRun, spec: RunSpec, budgetMs: number) {
		const directory = join(this.outputRoot, active.id);
		const [activity, losses] = await Promise.all([
			readRunActivity(directory),
			spec.limits?.stopOnDivergence === false
				? []
				: readTrainingLosses(directory),
		]);
		if (this.active !== active || active.cancelStatus) return;
		const elapsed = this.countTime(active);
		const progressed = active.hadOutput || activity !== active.activity;
		active.idleMs = progressed ? 0 : active.idleMs + elapsed;
		active.activity = activity;
		active.hadOutput = false;
		active.firstLoss ??= losses.find(Number.isFinite);
		this.update(active.id, { activeMs: active.activeMs });
		const limits = this.limits();
		const stop = findStopReason({
			activeMs: active.activeMs,
			budgetMs,
			maxMs:
				Math.min(
					limits.maxRunMinutes,
					spec.limits?.maxMinutes ?? limits.maxRunMinutes,
				) * MINUTE_MS,
			idleMs: active.idleMs,
			stallMs: (spec.limits?.stallMinutes ?? limits.stallMinutes) * MINUTE_MS,
			divergence: findDivergence(losses, active.firstLoss),
			freeDiskBytes: this.freeDiskBytes(),
			minFreeDiskBytes: limits.minFreeDiskGiB * GIB,
		});
		if (stop) this.stopActive(active, stop.reason, stop.message);
	}

	private stopActive(
		active: ActiveRun,
		stopReason: RunStopReason,
		message: string,
	) {
		active.logTail += `[anvil] Stopping the run: ${message}.\n`;
		active.cancelStatus = "failed";
		this.update(active.id, { status: "canceling", stopReason });
		active.child.stdin.end();
	}

	private finish(
		active: ActiveRun,
		exitCode: number | null,
		finishedAt = Date.now(),
	) {
		if (this.active !== active) return;
		clearTimeout(active.logTimer);
		clearTimeout(active.watchTimer);
		this.countTime(active);
		const status =
			active.cancelStatus ?? (exitCode === 0 ? "succeeded" : "failed");
		try {
			this.update(active.id, {
				status,
				activeMs: active.activeMs,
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
		if (status === "succeeded" || status === "failed")
			this.notify(active.id, status);
		this.advance();
	}

	private notify(id: string, status: "succeeded" | "failed") {
		const run = this.db
			.select()
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.id, id))
			.get();
		if (!run?.notify || !this.dependencies.notifyAgent) return;
		const budget =
			run.experimentId && experimentBudget(this.db, run.experimentId);
		void this.dependencies
			.notifyAgent(run.notify, {
				id,
				name: run.spec.name,
				status,
				stopReason: run.stopReason,
				...(budget &&
					run.experimentId && {
						experiment: {
							id: run.experimentId,
							runsLeft: budget.runsLeft,
							minutesLeft: Math.floor(budget.msLeft / MINUTE_MS),
						},
					}),
			})
			.catch((error) =>
				console.warn("[anvil-runs] could not wake the agent:", error),
			);
	}

	private update(id: string, values: Partial<StoredRun>) {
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

function readFreeDiskBytes(path: string) {
	try {
		const { bavail, bsize } = statfsSync(path);
		return bavail * bsize;
	} catch {
		return null;
	}
}
