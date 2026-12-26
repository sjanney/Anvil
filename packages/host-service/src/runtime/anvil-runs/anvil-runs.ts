import { randomUUID } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	statfsSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import {
	type CheckpointFormat,
	DEFAULT_TRAINING_LIMITS,
	isDatasetFile,
	isPaidPlace,
	minFreeDiskGiB,
	newestFirst,
	type RunConfiguration,
	type RunLabels,
	type RunPlace,
	type RunProvenance,
	type RunSpec,
	type RunStarter,
	type RunStatus,
	type RunStopReason,
	type TrainingLimits,
	wantsGpu,
} from "@anvil/core";
import {
	and,
	asc,
	count,
	desc,
	eq,
	getTableColumns,
	gte,
	inArray,
	isNotNull,
	isNull,
	ne,
	or,
	type SQL,
	sql,
} from "drizzle-orm";
import {
	anvilExperiments,
	anvilRunProposals,
	anvilTrainingRuns,
	type HostDb,
	hostSettings,
	projects,
	workspaces,
} from "../../db";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import {
	AnvilPlaces,
	type PlacesDependencies,
	type RemotePlace,
	remotePlace,
	rentedGpus,
} from "../anvil-places/places";
import {
	readAnswers,
	readRunArtifacts,
	readRunCurve,
	readRunMetrics,
	readRunProgress,
} from "./artifacts";
import {
	type CheckpointMarks,
	describeCheckpoint,
	isPartial,
	limitCheckpoints,
	pruneCheckpoints,
	readCheckpoints,
} from "./checkpoints";
import { readCodeSpace } from "./code-space";
import { pythonVersion, readTrainingCompute } from "./compute";
import { checkDataset } from "./dataset-check";
import {
	AnvilExperiments,
	assertExperimentAccepts,
	assertMetricIsWritten,
	assertNoTwin,
	experimentBudget,
} from "./experiments";
import {
	type FoundCheckpoint,
	findCheckpoints,
	keepCheckpoints,
} from "./found-checkpoints";
import {
	discoverGpus,
	type GpuDevice,
	type GpuLease,
	reserveGpus,
} from "./gpu";
import { GpuMonitor } from "./gpu-monitor";
import { HubDownloads } from "./hugging-face";
import type { KeepAwake } from "./keep-awake";
import { evaluationPayload, type ModelSource } from "./local-model";
import { LocalPlayground } from "./local-playground";
import { ENDED_FILE, STOP_GRACE_MS, startRunProcess } from "./local-process";
import { LogMetrics } from "./log-metrics";
import { readMachine } from "./machine";
import type { AgentNotice, Canceler, FinishedRun } from "./notify-agent";
import { checkProtectedRows } from "./protected-data";
import {
	deleteSnapshot,
	diffSnapshots,
	extractSnapshot,
	findDifferences,
	fingerprintData,
	pinnedRevisions,
	readCode,
	readEnvironment,
	shareSnapshot,
} from "./reproducibility";
import {
	collectResult,
	RESULT_FOLDER,
	type ResultPlan,
	writeResult,
} from "./result-export";
import {
	HUB_NAME,
	hubHeader,
	modelFiles,
	ResultUploads,
	withoutLocalPaths,
} from "./result-upload";
import { createRunBranch } from "./run-branch";
import type { RemoteRunProcess, RunProcess } from "./run-process";
import { listSavedFiles, previewSavedFiles } from "./saved-files";
import { shareableText } from "./share-safe";
import {
	localSpec,
	readSharedResult,
	type SharedRecord,
	saveSharedCode,
	shownCode,
} from "./shared-result";
import { StepTimes, stepTimesFile } from "./step-times";
import { folderBytes } from "./storage";
import { AnvilTestSets } from "./test-sets";
import { readTinyTextCheckpoint } from "./tiny-text-checkpoint";
import { TrainingError } from "./training-error";
import { TrainingSetup } from "./training-setup";
import {
	findDivergence,
	findStopReason,
	readRunActivity,
	readTrainingLosses,
} from "./watchdog";
import { findRunWorkspacePath } from "./workspace-runs";

const LOG_TAIL_CHARS = 64 * 1024;
const LOG_FLUSH_MS = 1000;
const OUTPUT_DRAIN_MS = 500;
const SAVE_RETRY_MS = 5000;
/** A file system can record a time a little after the clock of this process. */
const END_SLACK_MS = 2000;
const SUPERVISOR_POLL_MS = 100;
const WATCHDOG_MS = 15_000;
const DISK_RETRY_MS = 5000;
const GPU_RETRY_MS = 2000;
/** How long `nvidia-smi` can fail before the waiting runs fail too. */
const GPU_READ_LIMIT_MS = 2 * 60_000;
/** How long later runs can take free GPUs before the oldest waiting run. */
const GPU_OVERTAKE_MS = 10 * 60_000;
/** The run ended, but Anvil still has to copy its checkpoints. */
const SEARCH_PENDING = 0;
const QUEUE_WAIT_MS = 1000;
const MINUTE_MS = 60_000;
const GIB = 1024 ** 3;

const { notify: _runNotify, ...runColumns } =
	getTableColumns(anvilTrainingRuns);
const { notify: _proposalNotify, ...proposalColumns } =
	getTableColumns(anvilRunProposals);

type StoredRun = typeof anvilTrainingRuns.$inferSelect;
type Run = Omit<StoredRun, "notify">;
type AgentNoticeStatus = FinishedRun["status"];

export interface RunLinks {
	parentRunId?: string;
	experimentId?: string;
	hypothesis?: string;
	/** The agent to wake when the run ends. */
	notify?: TerminalAgentBinding;
	/** Where the run trains. Without it, on this machine. */
	place?: RunPlace;
	startedBy?: RunStarter;
}

interface RunOptions extends RunLinks {
	configuration?: RunConfiguration;
	provenance?: RunProvenance;
	/** The price that the host looked up for a paid place. */
	usdPerHour?: number;
}

export interface WaitingRun {
	id: string;
	reason: "disk" | "gpu" | "run";
	/** The free space that this run needs, when it waits for the disk. */
	neededBytes: number | null;
}

export interface AnvilRunsDependencies {
	freeDiskBytes?: (path: string) => number | null;
	watchdogMs?: number;
	discoverGpus?: typeof discoverGpus;
	reserveGpus?: typeof reserveGpus;
	gpuRetryMs?: number;
	gpuReadLimitMs?: number;
	gpuOvertakeMs?: number;
	notifyAgent?: (agent: TerminalAgentBinding, notice: AgentNotice) => void;
	places?: PlacesDependencies;
	/** Without it, the computer can go to sleep during a run. */
	keepAwake?: KeepAwake;
}
interface ActiveRun {
	id: string;
	child: RunProcess;
	logTail: string;
	logTruncated: boolean;
	logTimer?: NodeJS.Timeout;
	cancelStatus?: "canceled" | "interrupted" | "failed";
	canceledBy?: Canceler;
	watchTimer?: NodeJS.Timeout;
	lastTick: number;
	/** Leaves out the time that the machine slept. */
	activeMs: number;
	idleMs: number;
	activity: string;
	hadOutput: boolean;
	firstLoss?: number;
	usesGpu: boolean;
	lease?: GpuLease;
	logMetrics: LogMetrics;
	stepTimes: StepTimes;
	/** Where to look for checkpoints that the script saved outside its run folder. */
	cwd: string;
	startedAt: number;
	/** Set when the script has ended and Anvil saves its checkpoints. */
	ended?: { exitCode: number | null; finishedAt: number };
	/** Set for a run on another machine. */
	remote?: RemoteRunProcess;
	place: RemotePlace | null;
}

export class AnvilRuns {
	readonly modelDownloads = new HubDownloads();
	readonly uploads = new ResultUploads();
	readonly playground = new LocalPlayground();
	readonly trainingSetup: TrainingSetup;
	readonly experiments: AnvilExperiments;
	readonly testSets: AnvilTestSets;
	readonly places: AnvilPlaces;
	private readonly gpus = new GpuMonitor(() => this.hasLocalActive());
	private readonly recording = new Map<string, Promise<void>>();
	private diskRetry: NodeJS.Timeout | undefined;
	private gpuRetry: NodeJS.Timeout | undefined;
	private reservingGpus = false;
	private gpusUnreadSince: number | undefined;
	private gpuWait: { id: string; since: number } | undefined;
	private readonly active = new Map<string, ActiveRun>();
	private readonly finishedMetrics = new Map<string, Record<string, number>>();
	private ready = false;
	private readonly abandoned: string[];
	private searching: Promise<void> | undefined;
	private readonly recovery = Promise.withResolvers<void>();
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
		this.testSets = new AnvilTestSets(db);
		this.experiments = new AnvilExperiments(
			db,
			outputRoot,
			(id, by) => this.cancel(id, by),
			this.testSets,
		);
		this.places = new AnvilPlaces(db, dependencies.places);
		this.trainingSetup = new TrainingSetup(
			join(dirname(outputRoot), "training-python"),
			(python) => this.setPythonPath(python),
		);
		this.closeAbandonedRuns("running", "interrupted");
		this.abandoned = [
			...this.closeAbandonedRuns("canceling", "failed", true),
			...this.closeAbandonedRuns("canceling", "canceled"),
		];
		const previous = this.previousSupervisors();
		if (environmentReady || previous.length > 0) {
			void this.startWhenReady(environmentReady, previous);
		} else {
			this.becomeReady();
		}
	}

	private becomeReady() {
		const copies = this.searchAgain();
		if (copies.length === 0) return this.open();
		// Before a queued run can write over them.
		this.searching = (async () => {
			for (const copy of copies) if (!this.stopped) await copy();
		})()
			.catch((error) =>
				console.warn("[anvil-runs] could not keep the checkpoints:", error),
			)
			.finally(() => {
				this.searching = undefined;
				if (!this.stopped) this.open();
			});
	}

	private open() {
		this.ready = true;
		this.recovery.resolve();
		this.reattach();
		this.places.start();
		this.advance();
	}

	/** After a restart, a run can have newer checkpoints than the ones saved with it. */
	private async recovered(id: string) {
		if (this.unsearched().some((run) => run.id === id))
			await this.recovery.promise;
	}

	/** The newest runs. The pinned ones come too, however old they are. */
	list(limit = 100, withPinned = false) {
		const newest = this.rows(undefined, limit);
		if (!withPinned || newest.length < limit) return newest;
		const known = new Set(newest.map(({ id }) => id));
		const pinned = this.rows(isNotNull(anvilTrainingRuns.pinnedAt), limit);
		return [...newest, ...pinned.filter(({ id }) => !known.has(id))];
	}

	private rows(where: SQL | undefined, limit: number) {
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
				assignedGpuIds: anvilTrainingRuns.assignedGpuIds,
				place: anvilTrainingRuns.place,
				startedBy: anvilTrainingRuns.startedBy,
				usdPerHour: anvilTrainingRuns.usdPerHour,
				billedUsd: anvilTrainingRuns.billedUsd,
				contactLostAt: anvilTrainingRuns.contactLostAt,
				tags: anvilTrainingRuns.tags,
				pinnedAt: anvilTrainingRuns.pinnedAt,
				archivedAt: anvilTrainingRuns.archivedAt,
				hasSavedCode:
					sql`json_extract(${anvilTrainingRuns.provenance}, '$.snapshot') is not null`.mapWith(
						Boolean,
					),
			})
			.from(anvilTrainingRuns)
			.where(where)
			.orderBy(desc(anvilTrainingRuns.createdAt), desc(anvilTrainingRuns.id))
			.limit(limit)
			.all();
	}

	async listWithMetrics(limit?: number, withPinned?: boolean) {
		return Promise.all(
			this.list(limit, withPinned).map(async (run) => ({
				...run,
				metrics: await this.metrics(run.id, run.finishedAt !== null),
			})),
		);
	}

	/** Saved checkpoints of every ended run that the playground and evals can open. */
	async openCheckpoints() {
		const runs = this.db
			.select({
				id: anvilTrainingRuns.id,
				projectId: anvilTrainingRuns.projectId,
				spec: anvilTrainingRuns.spec,
			})
			.from(anvilTrainingRuns)
			.where(isNotNull(anvilTrainingRuns.finishedAt))
			.all();
		const saved = [];
		for (const run of runs) {
			const checkpoints = await Promise.all(
				limitCheckpoints(await this.checkpoints(run.id)).map(
					describeCheckpoint,
				),
			);
			const open = checkpoints.filter(({ format }) => format !== null);
			if (open.length === 0) continue;
			saved.push({
				newest: Math.max(...open.map(({ updatedAt }) => updatedAt)),
				checkpoints: open.map((checkpoint) => ({
					...checkpoint,
					runId: run.id,
					runName: run.spec.name,
					projectId: run.projectId,
				})),
			});
		}
		return saved
			.sort((a, b) => b.newest - a.newest)
			.flatMap(({ checkpoints }) => checkpoints);
	}

	/** Every checkpoint of a run, the newest first. */
	private checkpoints(id: string) {
		return readCheckpoints(join(this.outputRoot, id), this.marks(id));
	}

	private marks(id: string): CheckpointMarks {
		const run = this.db
			.select({
				kept: anvilTrainingRuns.keptCheckpoints,
				metric: anvilExperiments.metric,
				direction: anvilExperiments.direction,
			})
			.from(anvilTrainingRuns)
			.leftJoin(
				anvilExperiments,
				eq(anvilTrainingRuns.experimentId, anvilExperiments.id),
			)
			.where(eq(anvilTrainingRuns.id, id))
			.get();
		return {
			kept: run?.kept ?? [],
			goal:
				run?.metric && run.direction
					? { metric: run.metric, direction: run.direction }
					: undefined,
		};
	}

	/** A person can ask Anvil to keep a checkpoint, so that it is never removed by age. */
	async keepCheckpoint(id: string, name: string, keep: boolean) {
		this.require(id);
		await this.assertSaved(id, name);
		const kept = new Set(this.marks(id).kept);
		if (keep) kept.add(name);
		else kept.delete(name);
		this.update(id, { keptCheckpoints: [...kept] });
	}

	private async assertSaved(id: string, name: string) {
		if (!(await this.checkpoints(id)).some((entry) => entry.name === name))
			throw new TrainingError("NOT_FOUND", "The checkpoint does not exist.");
	}

	answers(id: string) {
		return readAnswers(join(this.outputRoot, this.require(id).id));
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
		const active = this.active.get(id);
		return run && active
			? { ...run, logTail: active.logTail, logTruncated: active.logTruncated }
			: run;
	}

	hasProject(projectId: string) {
		return Boolean(this.projectPath(projectId));
	}

	enqueue(
		projectId: string,
		spec: RunSpec,
		id: string = randomUUID(),
		// A notice is the first line of the log of the run.
		{ notice, ...options }: RunOptions & { notice?: string | null } = {},
	) {
		if (this.find(id)) return this.find(id);
		this.assertAccepts(projectId, options.experimentId, options);
		if (isPaidPlace(options.place))
			this.assertAffordable(spec, options.usdPerHour);
		this.db
			.insert(anvilTrainingRuns)
			.values({
				id,
				projectId,
				spec,
				...options,
				...(notice && { logTail: notice }),
				place: remotePlace(options.place),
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
		this.assertAccepts(projectId, options.experimentId, options);
		if (options.configuration?.recipe !== "evaluation")
			await this.assertMetricIsWritten(options.experimentId);
		if (spec.resume) await this.assertResumable(spec.resume);
		await this.assertPlaceCanRun(spec, options);
		const notice = await this.checkProtectedData(projectId, workspaceId, spec);
		const provenance = await this.provenance(projectId, workspaceId, spec, id);
		this.assertCopyable(options.place, provenance);
		const paid = await this.price(spec, options);
		const cwd = workspaceId
			? this.workspacePath(projectId, workspaceId)
			: this.projectPath(projectId);
		const startsTrial = options.experimentId && options.notify && cwd;
		const data = startsTrial
			? await fingerprintData(spec.data ?? [], cwd)
			: undefined;
		// Nothing waits between this check and the new run.
		if (startsTrial && options.experimentId)
			assertNoTwin(this.db, options.experimentId, {
				id,
				spec: paid.spec,
				provenance: provenance && { ...provenance, data },
				place: remotePlace(options.place),
			});
		return this.enqueue(projectId, paid.spec, id, {
			...options,
			notice,
			usdPerHour: paid.usdPerHour,
			provenance,
		});
	}

	/**
	 * A paid run keeps the time limit that it had when its price was accepted.
	 * The host looks up the price, so nobody can bring their own.
	 */
	async price(spec: RunSpec, { place }: { place?: RunPlace }) {
		if (place?.kind !== "provider") return { spec, usdPerHour: undefined };
		const { maxRunMinutes } = this.limits();
		const maxMinutes = Math.min(
			maxRunMinutes,
			spec.limits?.maxMinutes ?? maxRunMinutes,
		);
		return {
			spec: { ...spec, limits: { ...spec.limits, maxMinutes } },
			usdPerHour: await this.places
				.provider(place.provider)
				.usdPerHour(place.gpuType, rentedGpus(spec)),
		};
	}

	private assertAffordable(spec: RunSpec, usdPerHour: number | undefined) {
		const maxMinutes = spec.limits?.maxMinutes;
		if (usdPerHour === undefined || !maxMinutes)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"A paid run needs a price and a time limit.",
			);
		this.places.spending.assertFits(usdPerHour, maxMinutes);
	}

	private async assertPlaceCanRun(
		spec: RunSpec,
		{ place, configuration, startedBy }: RunOptions,
	) {
		const remote = remotePlace(place);
		if (!remote) return this.assertHasGpus(spec);
		if (remote.kind === "provider") {
			// An approved proposal is the only way for an agent to spend money.
			if (startedBy !== "user")
				throw new TrainingError(
					"PRECONDITION_FAILED",
					"This place costs money. Propose the run, so that a person can approve it.",
				);
			this.places.provider(remote.provider);
			return;
		}
		await this.places.machines.assertCanRun(
			remote.machineId,
			spec,
			configuration?.recipe === "lora",
		);
	}

	private assertCopyable(
		place: RunPlace | undefined,
		provenance: RunProvenance,
	) {
		if (remotePlace(place) && !provenance.snapshot)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Training on another machine copies the saved code. Anvil could not save it: the project must be a Git repository, with less than 100 MB of uncommitted files.",
			);
	}

	/** Runs the same spec again, with the live code or with the saved snapshot. */
	async rerun(
		id: string,
		{
			seed,
			name,
			exact = false,
			newId = randomUUID(),
			...links
		}: RunLinks & {
			seed?: number;
			name?: string;
			exact?: boolean;
			newId?: string;
		} = {},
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
		const recorded = original.provenance;
		const differences = await findDifferences(spec, recorded ?? {}, cwd);
		const started = this.find(newId);
		if (started) return { run: started, differences };
		this.assertAccepts(original.projectId, options.experimentId, options);
		await this.assertMetricIsWritten(options.experimentId);
		if (spec.resume) await this.assertResumable(spec.resume);
		await this.assertPlaceCanRun(spec, options);
		// The code of a shared result is not in the project.
		if (!exact && !recorded?.shared) {
			const run = await this.launch(original.projectId, workspaceId, spec, {
				...options,
				id: newId,
			});
			return { run, differences };
		}
		if (!recorded?.snapshot)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Anvil has no code snapshot for this run. Run it again with the current code.",
			);
		this.assertCopyable(options.place, recorded);
		let run: Run | undefined;
		try {
			await extractSnapshot(
				cwd,
				recorded.snapshot,
				join(this.outputRoot, newId),
			);
			await shareSnapshot(cwd, recorded.snapshot, newId);
			const paid = await this.price(spec, options);
			run = this.enqueue(original.projectId, paid.spec, newId, {
				...options,
				usdPerHour: paid.usdPerHour,
				provenance: {
					workspaceId: workspaceId ?? null,
					commit: recorded.commit,
					dirty: recorded.dirty,
					tree: recorded.tree,
					code: recorded.code,
					snapshot: recorded.snapshot,
					exact: true,
					shared: recorded.shared,
				},
			});
		} catch (error) {
			if (!this.find(newId)) {
				await rm(join(this.outputRoot, newId), {
					recursive: true,
					force: true,
				});
				await deleteSnapshot(cwd, newId);
			}
			throw error;
		}
		// ANVIL: an exact run on this machine reads the data of the saved code.
		const data =
			recorded.data && !remotePlace(options.place)
				? (
						await fingerprintData(
							spec.data ?? [],
							join(this.outputRoot, newId, "source"),
						)
					)
						.filter(
							({ path, hash }) =>
								recorded.data?.find((item) => item.path === path)?.hash !==
								hash,
						)
						.map(({ path }) => path)
				: differences.data;
		return { run, differences: { ...differences, code: false, data } };
	}

	/** Starts a new run that continues from a checkpoint of an ended run. */
	async resume(
		id: string,
		{
			checkpoint,
			name,
			maxMinutes,
			newId,
			...links
		}: RunLinks & {
			checkpoint?: string;
			name?: string;
			maxMinutes?: number;
			newId?: string;
		} = {},
	) {
		const original = this.require(id);
		if (original.provenance?.shared)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Anvil cannot resume a run of a shared result. Run it again from the start.",
			);
		await this.recovered(id);
		const saved = (await this.checkpoints(id)).filter(
			({ name }) => !isPartial(name),
		);
		// A final model without a step has no training state to continue from.
		const newest = saved.find(({ step }) => step !== null) ?? saved[0];
		const chosen = checkpoint ?? newest?.name;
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
			{ ...this.inherit(original, links), id: newId },
		);
	}

	/**
	 * Where a run finds its data. A workspace is a Git worktree, so files that Git
	 * ignores are only in the main project folder.
	 */
	findData(projectId: string, workspaceId: string | undefined, path: string) {
		const main = this.projectPath(projectId);
		const own = workspaceId ? this.workspacePath(projectId, workspaceId) : main;
		if (own && existsSync(resolve(own, path))) return path;
		if (main && existsSync(resolve(main, path))) return resolve(main, path);
		return null;
	}

	checkDataset(
		projectId: string,
		workspaceId: string | undefined,
		dataset: string,
		maxLength?: number,
	) {
		const cwd =
			(workspaceId && this.workspacePath(projectId, workspaceId)) ||
			this.projectPath(projectId);
		if (!cwd)
			throw new TrainingError(
				"NOT_FOUND",
				"The project is unavailable on this host.",
			);
		const found = isDatasetFile(dataset)
			? this.findData(projectId, workspaceId, dataset)
			: dataset;
		if (!found)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`The dataset file does not exist: ${dataset}. Give a path relative to the project, or a full path.`,
			);
		return checkDataset(found, {
			interpreter: this.pythonPath() ?? undefined,
			cwd,
			maxLength,
		});
	}

	note(id: string, notes: { hypothesis?: string; conclusion?: string }) {
		this.require(id);
		if (Object.values(notes).some((value) => value !== undefined))
			this.update(id, notes);
		return this.require(id);
	}

	label(id: string, { name, tags, pinned, archived }: RunLabels) {
		const run = this.require(id);
		if (archived && run.finishedAt === null)
			throw new TrainingError(
				"CONFLICT",
				"This run has not ended. Cancel it, or wait until it ends.",
			);
		const since = (isOn: boolean | undefined) =>
			isOn === undefined ? undefined : isOn ? Date.now() : null;
		const changes = {
			// The name is not part of the setup, so comparisons stay the same.
			spec: name === undefined ? undefined : { ...run.spec, name },
			tags,
			pinnedAt: since(pinned),
			archivedAt: since(archived),
		};
		if (Object.values(changes).some((value) => value !== undefined))
			this.update(id, changes);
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
		this.updateKeepAwake();
		this.advance();
		return this.limits();
	}

	/** A run on the user's own machine goes on without this computer. */
	private updateKeepAwake() {
		const { keepAwake } = this.dependencies;
		if (!this.limits().keepAwake) return keepAwake?.stop();
		keepAwake?.set(
			[...this.active.values()].some(({ place }) => place?.kind !== "ssh"),
		);
	}

	private require(id: string): Run {
		const run = this.find(id);
		if (!run) throw new TrainingError("NOT_FOUND", "Training run not found.");
		return run;
	}

	private assertAccepts(
		projectId: string,
		experimentId: string | undefined,
		run: Pick<RunOptions, "configuration"> = {},
	) {
		const { maxQueuedRuns } = this.limits();
		if (this.queue().queued >= maxQueuedRuns)
			throw new TrainingError(
				"TOO_MANY_REQUESTS",
				`The queue already holds ${maxQueuedRuns} runs, the limit on this host. Wait for a run to finish.`,
			);
		if (experimentId)
			assertExperimentAccepts(this.db, experimentId, projectId, run);
	}

	/** A proposal must pass this too, before a person sees it. */
	async assertMetricIsWritten(experimentId: string | undefined) {
		if (experimentId)
			await assertMetricIsWritten(this.db, this.outputRoot, experimentId);
	}

	private async assertHasGpus(spec: RunSpec) {
		if (!wantsGpu(spec)) return;
		const gpus = await (this.dependencies.discoverGpus ?? discoverGpus)().catch(
			() => null,
		);
		if (!gpus) return;
		const missing = spec.gpuIds.filter(
			(id) => !gpus.some(({ index }) => index === id),
		);
		if (missing.length === 0 && (spec.gpuCount ?? 0) <= gpus.length) return;
		const found =
			gpus.length === 0
				? "This machine has no NVIDIA GPU."
				: `This machine has ${gpus.length} NVIDIA GPU(s): ${gpus.map(({ index }) => index).join(", ")}.`;
		throw new TrainingError(
			"PRECONDITION_FAILED",
			process.platform === "darwin"
				? `${found} Start the run without a GPU request: scripts can use the Apple GPU directly.`
				: `${found} Change the GPU request and start the run again.`,
		);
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
		await this.assertSaved(runId, checkpoint);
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

	/** The files that a run would save now. Null if Anvil would save no code. */
	filesToSave(projectId: string, workspaceId?: string) {
		const cwd = workspaceId
			? this.workspacePath(projectId, workspaceId)
			: this.projectPath(projectId);
		return cwd ? previewSavedFiles(cwd) : null;
	}

	/** The files that a run saved although they are not in its commit. */
	savedFiles(id: string) {
		const run = this.require(id);
		const snapshot = run.provenance?.snapshot;
		if (!snapshot)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Anvil has no saved code for this run.",
			);
		return listSavedFiles(this.checkout(run).cwd, snapshot).catch(() => {
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"The saved code of this run is not in this repository.",
			);
		});
	}

	/** What changed in the code from the run `from` to the run `id`, and what `from` ran with. */
	async codeDiff(id: string, from: string) {
		const run = this.require(id);
		const baseline = this.require(from);
		if (baseline.projectId !== run.projectId)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Choose two runs of the same project.",
			);
		const before = baseline.provenance?.snapshot;
		const after = run.provenance?.snapshot;
		if (!before || !after)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Anvil has no saved code for one of these runs.",
			);
		const patch = await diffSnapshots(
			this.checkout(run).cwd,
			before,
			after,
		).catch(() => {
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"The saved code of one of these runs is not in this repository.",
			);
		});
		return { patch, baseline: baseline.provenance };
	}

	/** Makes a branch with the code of a run, and says in its commit what the run showed. */
	async createBranch(id: string) {
		const run = this.require(id);
		const snapshot = run.provenance?.snapshot;
		if (!snapshot)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Anvil has no saved code for this run.",
			);
		// A branch with only the shared code would delete the project's own files.
		if (run.provenance?.shared)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"The code of this run came from a shared result, not from this project.",
			);
		const { metrics } = await this.artifacts(id);
		const results = Object.entries(metrics ?? {}).map(
			([name, value]) => `- ${name}: ${value}`,
		);
		return createRunBranch(this.checkout(run).cwd, {
			id,
			name: run.spec.name,
			args: run.spec.args,
			snapshot,
			notes: [
				...(run.hypothesis ? [`Hypothesis: ${run.hypothesis}`] : []),
				...(run.conclusion ? [`Conclusion: ${run.conclusion}`] : []),
				...(results.length > 0 ? [`Results:\n${results.join("\n")}`] : []),
			],
		}).catch((error) => {
			const reason = String(error);
			throw new TrainingError(
				"PRECONDITION_FAILED",
				/reference already exists/.test(reason)
					? "This run already has a branch."
					: "Git could not make the branch. The saved code may not be in this repository.",
			);
		});
	}

	/**
	 * The report of an experiment, without paths of this machine. With `write`,
	 * also saved as report.md in Anvil's folder for the experiment.
	 */
	async experimentReport(
		id: string,
		{ stalledAt = null, write }: { stalledAt?: number | null; write: boolean },
	) {
		const { projectId, workspaceId } = await this.experiments.get(id);
		const paths = [
			workspaceId && this.workspacePath(projectId, workspaceId),
			this.projectPath(projectId),
		].filter((path): path is string => !!path);
		const markdown = shareableText(
			await this.experiments.report(id, { stalledAt }),
			paths,
		);
		const path = join(this.outputRoot, "experiments", id, "report.md");
		if (write) {
			await mkdir(dirname(path), { recursive: true });
			await writeFile(path, markdown);
		}
		return { markdown, path: write ? path : null };
	}

	/** The files of a folder that shows how a run was made. Without `write`, only their names. */
	async exportResult(
		id: string,
		{ write }: { write: boolean },
	): Promise<ResultPlan & { path: string }> {
		const run = this.require(id);
		if (["queued", "running", "canceling"].includes(run.status))
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Wait for the run to end before you export it.",
			);
		// Its arguments hold the test rows.
		if (run.configuration?.recipe === "evaluation")
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Export the run that trained the model, not its evaluation.",
			);
		const { samples, dataReport } = await this.progress(id);
		const { metrics } = await this.artifacts(id);
		const snapshot = run.provenance?.snapshot;
		const checkout = snapshot ? this.checkout(run).cwd : undefined;
		const { contents, plan } = await collectResult(
			{
				...run,
				samples,
				dataReport,
				metrics,
				others: await this.relatedResults(run),
			},
			snapshot && checkout ? { cwd: checkout, snapshot } : null,
			[checkout, this.projectPath(run.projectId)].filter(
				(path) => !!path,
			) as string[],
		);
		const path = join(this.outputRoot, id, RESULT_FOLDER);
		if (write) await writeResult(path, contents);
		return { ...plan, path };
	}

	/** What an upload of the run would send, and to which account. Sends nothing. */
	async uploadPlan(id: string) {
		const [{ files, leftOut }, account, checkpoints] = await Promise.all([
			this.exportResult(id, { write: false }),
			this.uploads.account(this.pythonPath() ?? "python3"),
			this.progress(id).then(({ checkpoints }) => checkpoints),
		]);
		const models = await Promise.all(
			checkpoints.map(async ({ name, format }) => ({
				name,
				files: (await this.modelFiles(id, name, format)).map(
					({ path, bytes }) => ({ path, bytes }),
				),
			})),
		);
		return {
			account,
			files,
			leftOut,
			checkpoints: models.filter((model) => model.files.length > 0),
		};
	}

	/** Sends the result to a private repository. Ends before the upload does. */
	async uploadResult(
		id: string,
		{
			account,
			name,
			checkpoint,
		}: { account: string; name: string; checkpoint?: string },
	) {
		if (!HUB_NAME.test(name))
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Use letters, numbers, dots, hyphens and underscores in the name.",
			);
		const run = this.require(id);
		const assertIdle = () => {
			if (this.uploads.isActive(id))
				throw new TrainingError("CONFLICT", "This run is already uploading.");
		};
		// The files of an upload must not change under it.
		assertIdle();
		const { checkpoints, dataReport } = await this.progress(id);
		const saved = checkpoints.find((entry) => entry.name === checkpoint);
		if (checkpoint && !saved)
			throw new TrainingError("NOT_FOUND", "The checkpoint does not exist.");
		const { path: folder, files } = await this.exportResult(id, {
			write: true,
		});
		const model = saved
			? await this.modelFiles(id, saved.name, saved.format)
			: [];
		assertIdle();
		// Beside the exported folder, which stays as it is.
		const scratch = join(this.outputRoot, id, "anvil-upload");
		await rm(scratch, { recursive: true, force: true });
		await mkdir(scratch, { recursive: true });
		const card = join(scratch, "README.md");
		await writeFile(
			card,
			hubHeader(dataReport, model) +
				(await readFile(join(folder, "README.md"), "utf8")),
		);
		assertIdle();
		this.uploads.start(id, this.pythonPath() ?? "python3", { account, name }, [
			{ path: "README.md", source: card },
			...files
				.filter(({ path }) => path !== "README.md")
				.map(({ path }) => ({ path, source: join(folder, path) })),
			...(await withoutLocalPaths(
				model,
				scratch,
				[this.projectPath(run.projectId), this.outputRoot].filter(
					(path) => !!path,
				) as string[],
			)),
		]);
	}

	private modelFiles(
		id: string,
		name: string,
		format: CheckpointFormat | null,
	) {
		return modelFiles(join(this.outputRoot, id), name, format);
	}

	/** What a shared folder holds, and what this computer needs to run it. Runs nothing. */
	async openResult(folder: string, projectId: string) {
		const { record, files, ignored, digest } = await readSharedResult(folder);
		const shown = {
			name: record.name,
			digest,
			recordedStatus: record.status,
			metrics: record.metrics,
			gpus: record.gpus,
			system: record.environment?.platform ?? null,
			files: shownCode(files),
			ignored,
		};
		const { cwd, spec, found, missing, hasRemovedKey } = await this.localShared(
			record,
			projectId,
		);
		const [{ packages }, data] = await Promise.all([
			findDifferences(spec, { environment: record.environment }, cwd),
			fingerprintData([...found.values()], cwd),
		]);
		const changedData = [...found.keys()].filter((name, index) => {
			const was = record.data.find(({ path }) => path === name);
			const now = data[index];
			// Other fingerprints hold times, which differ on every computer.
			return (
				was?.kind === "content" &&
				now?.kind === "content" &&
				was.hash !== now.hash
			);
		});
		return {
			...shown,
			command: spec.command,
			args: spec.args,
			localGpus: spec.gpuCount ?? 0,
			missing,
			hasRemovedKey,
			changedData,
			/** Null when Anvil does not know the packages of one side. */
			packages,
		};
	}

	/** Runs the shared code. `digest` proves that it is what the person saw. */
	async rerunResult(
		folder: string,
		projectId: string,
		digest: string,
		{ newId = randomUUID(), ...options }: RunLinks & { newId?: string } = {},
	) {
		const started = this.find(newId);
		if (started) return started;
		if (options.startedBy !== "user")
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"A shared result holds the code of another person. Only a person can start it: open it in the app, or use a terminal outside Anvil.",
			);
		const result = await readSharedResult(folder);
		const { record } = result;
		if (result.digest !== digest)
			throw new TrainingError(
				"CONFLICT",
				"The folder changed after you opened it. Open it again and read the code.",
			);
		const { cwd, spec, missing, hasRemovedKey } = await this.localShared(
			record,
			projectId,
		);
		if (missing.length > 0)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`These files are not in the project: ${missing.join(", ")}. Put them there first.`,
			);
		if (hasRemovedKey)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"The command had a key, which Anvil took out. Run it yourself with your own key.",
			);
		this.assertAccepts(projectId, options.experimentId);
		const versioned = (item: typeof record.model) =>
			typeof item === "object" && item ? item : undefined;
		const idOf = (item: typeof record.model) =>
			(typeof item === "object" ? item?.id : item) ?? undefined;
		const { tree, snapshot } = await saveSharedCode(cwd, result.files, newId);
		try {
			await extractSnapshot(cwd, snapshot, join(this.outputRoot, newId));
			return this.enqueue(projectId, spec, newId, {
				...options,
				configuration: {
					recipe: record.recipe ?? "project-script",
					model: idOf(record.model),
					dataset: idOf(record.dataset),
				},
				provenance: {
					workspaceId: null,
					commit: null,
					dirty: null,
					tree,
					code: tree,
					snapshot,
					exact: true,
					shared: {
						id: record.id,
						name: record.name,
						metrics: record.metrics,
						model: versioned(record.model),
						dataset: versioned(record.dataset),
					},
				},
			});
		} catch (error) {
			if (!this.find(newId)) {
				await rm(join(this.outputRoot, newId), {
					recursive: true,
					force: true,
				});
				await deleteSnapshot(cwd, newId);
			}
			throw error;
		}
	}

	private async localShared(record: SharedRecord, projectId: string) {
		const cwd = this.projectPath(projectId);
		if (!cwd)
			throw new TrainingError(
				"NOT_FOUND",
				"The project is unavailable on this host.",
			);
		const gpus = record.gpus
			? await (this.dependencies.discoverGpus ?? discoverGpus)().catch(() => [])
			: [];
		return {
			cwd,
			...localSpec(record, {
				projectPath: cwd,
				python: this.pythonPath() ?? "python3",
				gpus: gpus.length,
			}),
		};
	}

	/** The finished runs to judge a run against: other seeds, and its experiment. */
	private async relatedResults(run: Run) {
		const setup = (other: Pick<Run, "spec" | "provenance">) =>
			JSON.stringify([
				other.spec.command,
				other.spec.args,
				other.provenance?.code,
			]);
		const others = this.db
			.select()
			.from(anvilTrainingRuns)
			.where(
				and(
					eq(anvilTrainingRuns.projectId, run.projectId),
					eq(anvilTrainingRuns.status, "succeeded"),
					ne(anvilTrainingRuns.id, run.id),
				),
			)
			.orderBy(desc(anvilTrainingRuns.createdAt))
			.limit(1000)
			.all()
			.filter(
				(other) =>
					other.configuration?.recipe !== "evaluation" &&
					((run.experimentId && other.experimentId === run.experimentId) ||
						setup(other) === setup(run)),
			)
			.slice(0, 50);
		return Promise.all(
			others.map(async ({ id, spec }) => ({
				name: spec.name,
				seed: spec.seed ?? null,
				metrics: (await this.artifacts(id)).metrics,
			})),
		);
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
			place: links.place ?? original.place ?? undefined,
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
					this.gpus.readings(),
				),
			};
		}
		return this.computeProbe.result;
	}

	/** What each GPU did in the last minutes. */
	async gpuHistory(minutes: number) {
		await this.gpus.readings();
		return this.gpus.history(minutes);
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

	hasLocalActive() {
		return [...this.active.values()].some(({ place }) => !place);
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
			waiting: this.waiting(),
			queued: counts.find(({ status }) => status === "queued")?.total ?? 0,
			active: counts
				.filter(({ status }) => status !== "queued")
				.reduce((sum, entry) => sum + entry.total, 0),
		};
	}

	/** Why each queued run has not started yet. */
	private waiting(): WaitingRun[] {
		const queued = this.queuedRuns();
		if (queued.length === 0) return [];
		const free = this.freeDiskBytes();
		const limits = this.limits();
		return queued.map(({ id, spec, place }) => {
			const neededBytes = minFreeDiskGiB(spec, limits) * GIB;
			return free !== null && free < neededBytes
				? { id, reason: "disk", neededBytes }
				: {
						id,
						reason: wantsGpu(spec) && !place ? "gpu" : "run",
						neededBytes: null,
					};
		});
	}

	private queuedRuns() {
		return this.db
			.select()
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.status, "queued"))
			.orderBy(asc(anvilTrainingRuns.createdAt), sql`rowid`)
			.all();
	}

	/** Turns a run and one of its checkpoints into something that a script can open. */
	/** Without a request, the queue hides NVIDIA GPUs from the script. */
	async evaluationGpuCount(source: ModelSource) {
		if (source.tiny) return undefined;
		const gpus = await (this.dependencies.discoverGpus ?? discoverGpus)().catch(
			() => [],
		);
		return gpus.length > 0 ? 1 : undefined;
	}

	async modelSource({
		model,
		checkpointRunId,
		checkpoint = "bigram.json",
	}: {
		model?: string;
		checkpointRunId?: string;
		checkpoint?: string;
	}): Promise<ModelSource> {
		if (!checkpointRunId) {
			if (model) return { model };
			throw new TrainingError("PRECONDITION_FAILED", "Choose a model.");
		}
		const run = this.require(checkpointRunId);
		const { path } = await this.artifacts(checkpointRunId);
		const found = (await this.checkpoints(checkpointRunId)).find(
			({ name }) => name === checkpoint,
		);
		const saved = found && (await describeCheckpoint(found));
		const folder = join(path, "checkpoints", checkpoint);
		if (saved?.format === "tiny-text")
			return { tiny: await readTinyTextCheckpoint(path) };
		if (saved?.format === "adapter" && saved.baseModel)
			return { model: saved.baseModel, adapter: folder };
		if (saved?.format === "model")
			return { model: folder, tokenizer: model ?? run.configuration?.model };
		throw new TrainingError(
			"PRECONDITION_FAILED",
			"Anvil cannot open this checkpoint. Save the model and its tokenizer with save_pretrained().",
		);
	}

	/** Removes an ended run with its files and its code snapshot. */
	async remove(id: string) {
		const run = this.require(id);
		if (["queued", "running", "canceling"].includes(run.status))
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Wait for the run to end before you delete it.",
			);
		if (this.uploads.isActive(id))
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Wait for the upload to end before you delete this run.",
			);
		if (run.experimentId && experimentBudget(this.db, run.experimentId).active)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"This run is part of an active experiment. End the experiment first.",
			);
		await this.recovered(id);
		await this.searching;
		this.assertNotNeeded(id);
		await rm(join(this.outputRoot, id), { recursive: true, force: true });
		const cwd = this.projectPath(run.projectId);
		if (cwd) await deleteSnapshot(cwd, id);
		this.db.delete(anvilTrainingRuns).where(eq(anvilTrainingRuns.id, id)).run();
		this.finishedMetrics.delete(id);
		if (run.place?.kind === "ssh")
			void this.places.machines.deleteRunFolder(run.place.machineId, id);
		this.advance();
	}

	async removeCheckpoint(id: string, name: string) {
		const run = this.require(id);
		if (["running", "canceling"].includes(run.status))
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Wait for the run to end before you delete its checkpoints.",
			);
		await this.recovered(id);
		await this.assertSaved(id, name);
		this.assertNotNeeded(id, name);
		await rm(join(this.outputRoot, id, "checkpoints", name), {
			recursive: true,
			force: true,
		});
		this.advance();
	}

	/** The waiting run or proposal that reads a checkpoint of the run `id`. */
	private dependent(id: string, checkpoint?: string) {
		const folder = join(
			this.outputRoot,
			id,
			...(checkpoint ? ["checkpoints", checkpoint] : []),
		);
		// `step-1` must not match `step-10`.
		const path = new RegExp(
			`${folder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w.-])`,
		);
		const needs = ({ resume, args }: RunSpec) =>
			(resume?.runId === id &&
				(!checkpoint || resume.checkpoint === checkpoint)) ||
			path.test([...args, evaluationPayload({ args })].join("\n"));
		const run = this.db
			.select({ spec: anvilTrainingRuns.spec })
			.from(anvilTrainingRuns)
			.where(
				and(
					inArray(anvilTrainingRuns.status, ["queued", "running", "canceling"]),
					ne(anvilTrainingRuns.id, id),
				),
			)
			.all()
			.find(({ spec }) => needs(spec));
		if (run) return { kind: "run" as const, name: run.spec.name };
		const proposal = this.db
			.select({ spec: anvilRunProposals.spec })
			.from(anvilRunProposals)
			.where(eq(anvilRunProposals.status, "pending"))
			.all()
			.find(({ spec }) => needs(spec));
		return proposal && { kind: "proposal" as const, name: proposal.spec.name };
	}

	private assertNotNeeded(id: string, checkpoint?: string) {
		const dependent = this.dependent(id, checkpoint);
		if (!dependent) return;
		const { kind, name } = dependent;
		throw new TrainingError(
			"PRECONDITION_FAILED",
			kind === "run"
				? `The run "${name}" needs a checkpoint of this run. Wait for it to end, or cancel it.`
				: `The proposal "${name}" needs a checkpoint of this run. Approve or decline it first.`,
		);
	}

	/** Removes a downloaded model. False while it downloads. */
	async removeModel(model: string) {
		const name = model.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		// `org/model` must not match `org/model-large`.
		const mention = new RegExp(`(?<![\\w./-])${name}(?![\\w./-])`);
		const user = this.db
			.select({
				spec: anvilTrainingRuns.spec,
				configuration: anvilTrainingRuns.configuration,
				place: anvilTrainingRuns.place,
			})
			.from(anvilTrainingRuns)
			.where(
				inArray(anvilTrainingRuns.status, ["queued", "running", "canceling"]),
			)
			.all()
			.find(
				({ spec, configuration, place }) =>
					// Another machine has its own copy.
					!place &&
					(configuration?.model === model ||
						mention.test([...spec.args, evaluationPayload(spec)].join("\n"))),
			);
		if (user)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`The run "${user.spec.name}" uses this model. Wait for it to end, or cancel it.`,
			);
		return this.modelDownloads.remove(model, this.pythonPath() ?? undefined);
	}

	/** Keeps the best and the last checkpoint of each ended run. With `onlyList`, counts the others. */
	async removeOldCheckpoints({ onlyList }: { onlyList: boolean }) {
		const runs = this.db
			.select({ id: anvilTrainingRuns.id })
			.from(anvilTrainingRuns)
			// The script of an interrupted run can still be writing.
			.where(
				inArray(anvilTrainingRuns.status, ["succeeded", "failed", "canceled"]),
			)
			.all();
		const total = { runs: 0, checkpoints: 0, bytes: 0 };
		for (const { id } of runs) {
			const { removed, bytes } = await pruneCheckpoints(
				join(this.outputRoot, id),
				{
					keepLast: 1,
					marks: () => this.marks(id),
					isNeeded: (name) => Boolean(this.dependent(id, name)),
					onlyList,
				},
			);
			if (removed.length === 0) continue;
			total.runs += 1;
			total.checkpoints += removed.length;
			total.bytes += bytes;
		}
		if (!onlyList) this.advance();
		return total;
	}

	/** The disk space of each run, largest first. */
	/** The bytes that each run uses on this machine, the largest first. */
	async runSizes() {
		const runs = this.db
			.select({ id: anvilTrainingRuns.id, spec: anvilTrainingRuns.spec })
			.from(anvilTrainingRuns)
			.all();
		const sizes = [];
		for (const { id, spec } of runs) {
			sizes.push({
				id,
				name: spec.name,
				seed: spec.seed ?? null,
				bytes: await folderBytes(join(this.outputRoot, id)),
			});
		}
		return sizes.sort((a, b) => b.bytes - a.bytes);
	}

	/** The disk space of code. Not a part of `storage`, because it can take a minute. */
	codeSpace() {
		const folders = this.db
			.select({
				id: workspaces.id,
				name: workspaces.name,
				branch: workspaces.branch,
				path: workspaces.worktreePath,
			})
			.from(workspaces)
			// A local workspace is the user's own checkout.
			.where(ne(workspaces.type, "local"))
			.all();
		const repos = this.db
			.select({ path: projects.repoPath })
			.from(projects)
			.all();
		return readCodeSpace(
			folders.map(({ id, name, branch, path }) => ({
				id,
				name: name || branch,
				path,
			})),
			repos.map(({ path }) => path),
		);
	}

	async storage() {
		const sizes = await this.runSizes();
		return {
			freeBytes: this.freeDiskBytes(),
			runsBytes: sizes.reduce((sum, { bytes }) => sum + bytes, 0),
			runs: sizes.filter(({ bytes }) => bytes > 0).slice(0, 20),
		};
	}

	progress(id: string) {
		return readRunProgress(join(this.outputRoot, id), this.marks(id));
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
		{
			notify,
			experimentId,
			hypothesis,
			place,
			usdPerHour,
			configuration,
		}: Omit<RunLinks, "parentRunId"> &
			Pick<RunOptions, "configuration" | "usdPerHour"> = {},
	) {
		if (experimentId) assertExperimentAccepts(this.db, experimentId, projectId);
		return this.db
			.insert(anvilRunProposals)
			.values({
				id: randomUUID(),
				projectId,
				workspaceId,
				spec,
				notify,
				experimentId,
				hypothesis,
				place: remotePlace(place),
				usdPerHour,
				configuration,
				status: "pending",
				createdAt: Date.now(),
			})
			.returning(proposalColumns)
			.get();
	}

	decline(id: string) {
		const declined = this.db
			.update(anvilRunProposals)
			.set({ status: "declined" })
			.where(
				and(
					eq(anvilRunProposals.id, id),
					eq(anvilRunProposals.status, "pending"),
				),
			)
			.returning()
			.get();
		if (declined?.notify)
			this.dependencies.notifyAgent?.(declined.notify, {
				id,
				name: declined.spec.name,
				status: "declined",
			});
		return this.proposal(id);
	}

	async approve(id: string, editedSpec?: RunSpec) {
		const proposal = this.proposal(id);
		if (!proposal || proposal.status !== "pending") return proposal;
		this.assertAccepts(proposal.projectId, proposal.experimentId ?? undefined);
		const spec = editedSpec ?? proposal.spec;
		if (spec.resume) await this.assertResumable(spec.resume);
		const place = proposal.place ?? undefined;
		const paid = isPaidPlace(place);
		// The person who approves is the one who spends.
		await this.assertPlaceCanRun(spec, {
			place,
			startedBy: "user",
			configuration: proposal.configuration ?? undefined,
		});
		const notice = await this.checkProtectedData(
			proposal.projectId,
			proposal.workspaceId ?? undefined,
			spec,
		);
		const now = paid
			? await this.price(proposal.spec, { place })
			: { spec, usdPerHour: undefined };
		if (
			now.usdPerHour !== undefined &&
			now.usdPerHour > (proposal.usdPerHour ?? 0) + 1e-9
		)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`The price rose from $${proposal.usdPerHour} to $${now.usdPerHour} per hour after this run was proposed. Decline it and ask for a new proposal.`,
			);
		const priced = await this.price(spec, { place });
		const provenance = await this.provenance(
			proposal.projectId,
			proposal.workspaceId ?? undefined,
			spec,
			id,
		);
		this.assertCopyable(place, provenance);
		const approved = this.db.transaction((transaction) => {
			const updated = transaction
				.update(anvilRunProposals)
				.set({
					status: "approved",
					...((editedSpec || paid) && { spec: priced.spec }),
				})
				.where(
					and(
						eq(anvilRunProposals.id, id),
						eq(anvilRunProposals.status, "pending"),
					),
				)
				.returning()
				.get();
			if (updated) {
				if (updated.experimentId)
					assertExperimentAccepts(
						this.db,
						updated.experimentId,
						updated.projectId,
					);
				if (paid) this.assertAffordable(updated.spec, priced.usdPerHour);
				transaction
					.insert(anvilTrainingRuns)
					.values({
						id,
						projectId: proposal.projectId,
						spec: updated.spec,
						provenance,
						notify: updated.notify,
						experimentId: updated.experimentId,
						hypothesis: updated.hypothesis,
						place: updated.place,
						usdPerHour: priced.usdPerHour,
						configuration: updated.configuration,
						startedBy: "agent",
						status: "queued",
						...(notice && { logTail: notice }),
						createdAt: Date.now(),
					})
					.run();
			}
			return updated;
		});
		if (approved) this.advance();
		if (
			approved?.notify &&
			editedSpec &&
			JSON.stringify(editedSpec) !== JSON.stringify(proposal.spec)
		)
			this.dependencies.notifyAgent?.(approved.notify, {
				id,
				name: approved.spec.name,
				status: "edited",
			});
		return this.proposal(id);
	}

	async artifacts(id: string) {
		const path = join(this.outputRoot, id);
		return { path, ...(await readRunArtifacts(path, this.marks(id))) };
	}

	/** An agent that cancels its own run, `by` its terminal, needs no message about it. */
	cancel(id: string, by?: string) {
		const canceledBy = by ? "agent" : "user";
		if (by)
			this.db
				.update(anvilTrainingRuns)
				.set({ notify: null })
				.where(
					and(
						eq(anvilTrainingRuns.id, id),
						sql`json_extract(${anvilTrainingRuns.notify}, '$.terminalId') = ${by}`,
					),
				)
				.run();
		const run = this.find(id);
		if (run?.status === "queued") {
			this.update(id, { status: "canceled", finishedAt: Date.now() });
			this.notify(id, "canceled", canceledBy);
		}
		const active = this.active.get(id);
		// The script ended by itself, so its own result counts.
		if (active?.ended) return this.find(id);
		if (active && !active.cancelStatus) {
			active.cancelStatus = "canceled";
			active.canceledBy = canceledBy;
			this.update(id, { status: "canceling" });
			active.child.stdin.end();
		} else if (active?.remote && run?.contactLostAt) {
			// A second request gives up on a machine that may never answer.
			active.remote.abandon();
		}
		return this.find(id);
	}

	cancelProject(projectId: string) {
		this.db
			.update(anvilTrainingRuns)
			.set({ notify: null })
			.where(
				and(
					eq(anvilTrainingRuns.projectId, projectId),
					isNull(anvilTrainingRuns.finishedAt),
				),
			)
			.run();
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
		this.dependencies.keepAwake?.stop();
		this.playground.stop();
		this.recovery.resolve();
		this.modelDownloads.stop();
		this.uploads.stop();
		this.trainingSetup.cancel();
		this.gpus.stop();
		this.places.stop();
		clearTimeout(this.diskRetry);
		clearTimeout(this.gpuRetry);
		for (const active of [...this.active.values()]) {
			if (active.ended) {
				const { exitCode, finishedAt } = active.ended;
				this.finish(active, exitCode, finishedAt, SEARCH_PENDING);
				continue;
			}
			if (active.remote) {
				this.letGo(active, active.remote);
				continue;
			}
			active.cancelStatus ??= "interrupted";
			clearTimeout(active.logTimer);
			active.child.stdin.end();
			this.finish(active, null);
		}
	}

	/** A run on another machine goes on. The next start of the host finds it. */
	private letGo(active: ActiveRun, remote: RemoteRunProcess) {
		clearTimeout(active.logTimer);
		clearTimeout(active.watchTimer);
		remote.detach();
		active.logMetrics.flush();
		this.update(active.id, {
			logTail: active.logTail,
			logTruncated: active.logTruncated,
			activeMs: active.activeMs,
		});
		this.active.delete(active.id);
	}

	private reattach() {
		if (this.stopped) return;
		const unfinished = this.db
			.select()
			.from(anvilTrainingRuns)
			.where(
				and(
					inArray(anvilTrainingRuns.status, ["running", "canceling"]),
					isNotNull(anvilTrainingRuns.place),
				),
			)
			.all();
		for (const run of unfinished) {
			try {
				const cwd = this.checkoutIfAny(run);
				this.watch(run, this.remoteProcess(run, cwd), cwd, undefined);
			} catch (error) {
				this.fail(run.id, error);
				continue;
			}
			const active = this.active.get(run.id);
			if (active && run.status === "canceling") {
				active.cancelStatus = run.stopReason ? "failed" : "canceled";
				active.child.stdin.end();
			}
		}
	}

	/** Only a remote run that has not started yet needs the checkout. */
	private checkoutIfAny(run: StoredRun) {
		try {
			return this.runFolder(run);
		} catch {
			return "";
		}
	}

	private closeAbandonedRuns(
		from: RunStatus,
		to: AgentNoticeStatus,
		stoppedByAnvil = false,
	): string[] {
		const closed = this.db
			.update(anvilTrainingRuns)
			.set({ status: to, finishedAt: Date.now() })
			.where(
				and(
					eq(anvilTrainingRuns.status, from),
					// A run on another machine goes on without this host.
					isNull(anvilTrainingRuns.place),
					stoppedByAnvil ? isNotNull(anvilTrainingRuns.stopReason) : undefined,
				),
			)
			.returning({ id: anvilTrainingRuns.id })
			.all();
		for (const { id } of closed) this.notify(id, to);
		return closed.map(({ id }) => id);
	}

	/** Local runs that ended while no host could look for their checkpoints. */
	private unsearched() {
		return this.db
			.select()
			.from(anvilTrainingRuns)
			.where(
				and(
					isNull(anvilTrainingRuns.place),
					isNotNull(anvilTrainingRuns.startedAt),
					or(
						eq(anvilTrainingRuns.checkpointsSearchedAt, SEARCH_PENDING),
						and(
							isNull(anvilTrainingRuns.checkpointsSearchedAt),
							or(
								eq(anvilTrainingRuns.status, "interrupted"),
								inArray(anvilTrainingRuns.id, this.abandoned),
							),
						),
					),
				),
			)
			.all();
	}

	/** Looks for the checkpoints of those runs, and returns the copies to make. */
	private searchAgain() {
		return this.unsearched().flatMap((run) => {
			const save = (log: string[]) =>
				this.update(run.id, {
					checkpointsSearchedAt: Date.now(),
					...(log.length > 0 && {
						logTail: (run.logTail + log.join("")).slice(-LOG_TAIL_CHARS),
					}),
				});
			try {
				const { found, notes } = this.search(
					run,
					this.searchRoot(run),
					run.startedAt ?? 0,
					this.endedAt(run),
				);
				if (found.length === 0) {
					save(notes);
					return [];
				}
				const runDir = join(this.outputRoot, run.id);
				return async () => save([await this.keep(runDir, found), ...notes]);
			} catch (error) {
				console.warn("[anvil-runs] could not look for checkpoints:", error);
				return [];
			}
		});
	}

	/** An exact rerun trains in its own copy of the code. */
	private searchRoot(run: StoredRun) {
		return run.provenance?.exact
			? join(this.outputRoot, run.id, "source")
			: this.runFolder(run);
	}

	/** The latest time at which the script of an ended run can have written. */
	private endedAt({ id, status, finishedAt }: StoredRun) {
		try {
			return (
				statSync(join(this.outputRoot, id, ENDED_FILE)).mtimeMs + END_SLACK_MS
			);
		} catch {
			// The script had this long to save after the host let go of it.
			const grace = status === "interrupted" ? STOP_GRACE_MS : 0;
			return (finishedAt ?? Date.now()) + grace + END_SLACK_MS;
		}
	}

	/**
	 * The checkpoints that the script of a run saved outside its run folder. One
	 * written while another run used the same folder has no known owner, so it stays.
	 */
	private search(
		run: Pick<StoredRun, "id">,
		root: string,
		since: number,
		until?: number,
	) {
		const runDir = join(this.outputRoot, run.id);
		const isKept = (path: string) =>
			["checkpoints", "source"].some((name) =>
				(path + sep).startsWith(join(runDir, name) + sep),
			);
		const others = this.db
			.select()
			.from(anvilTrainingRuns)
			.where(
				and(
					isNull(anvilTrainingRuns.place),
					isNotNull(anvilTrainingRuns.startedAt),
					ne(anvilTrainingRuns.id, run.id),
					// Only a run that was active since then can have written one.
					or(
						isNull(anvilTrainingRuns.finishedAt),
						gte(anvilTrainingRuns.finishedAt, since - STOP_GRACE_MS),
					),
				),
			)
			.all()
			// The built-in recipes save only in their own run folder.
			.filter(
				({ configuration }) =>
					!configuration || configuration.recipe === "project-script",
			)
			.flatMap((other) => {
				try {
					return [
						{
							name: other.spec.name,
							root: this.searchRoot(other),
							from: other.startedAt ?? 0,
							to:
								other.finishedAt === null
									? Number.POSITIVE_INFINITY
									: this.endedAt(other) - END_SLACK_MS,
						},
					];
				} catch {
					return [];
				}
			});
		const unclear = new Map<string, string[]>();
		const found = findCheckpoints(root, since, until).filter((checkpoint) => {
			const other = others.find(
				({ root, from, to }) =>
					checkpoint.path.startsWith(root + sep) &&
					checkpoint.written >= from &&
					checkpoint.written <= to,
			);
			if (other)
				unclear.set(other.name, [
					...(unclear.get(other.name) ?? []),
					checkpoint.path,
				]);
			return !other;
		});
		found.push(
			...findCheckpoints(runDir, since, until).filter(
				({ path }) => !isKept(path),
			),
		);
		const notes = [...unclear].map(
			([name, paths]) =>
				`[anvil] Did not take ${paths.length} checkpoint(s): the run "${name}" used the same folder when they were written, so Anvil cannot tell which run saved them. They are still in: ${paths.join(", ")}\n`,
		);
		const links = found.reduce((sum, { links }) => sum + links, 0);
		if (links > 0)
			notes.push(
				`[anvil] Did not copy ${links} symbolic link(s) in the checkpoints.\n`,
			);
		return { found, notes };
	}

	private get supervisorPidFile() {
		return join(this.outputRoot, "supervisor.pid");
	}

	private previousSupervisors() {
		try {
			return readFileSync(this.supervisorPidFile, "utf8")
				.split("\n")
				.map(Number)
				.filter((pid) => pid > 1 && isAlive(pid));
		} catch {
			return [];
		}
	}

	private async startWhenReady(
		environmentReady: Promise<unknown> | undefined,
		previous: number[],
	) {
		await environmentReady?.catch(() => {});
		// The pid can belong to an unrelated process after a reboot, so limit the wait.
		const deadline = Date.now() + STOP_GRACE_MS + OUTPUT_DRAIN_MS;
		while (previous.some(isAlive) && Date.now() < deadline) {
			await new Promise((resolve) => setTimeout(resolve, SUPERVISOR_POLL_MS));
		}
		if (!this.stopped) this.becomeReady();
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

	/** Refuses data that holds rows of a protected test set. */
	private checkProtectedData(
		projectId: string,
		workspaceId: string | undefined,
		spec: RunSpec,
	) {
		const cwd = workspaceId
			? this.workspacePath(projectId, workspaceId)
			: this.projectPath(projectId);
		return cwd ? checkProtectedRows(cwd, spec.data) : null;
	}

	async provenance(
		projectId: string,
		workspaceId: string | undefined,
		spec: RunSpec,
		runId: string,
	): Promise<RunProvenance> {
		const cwd = workspaceId
			? this.workspacePath(projectId, workspaceId)
			: this.projectPath(projectId);
		return {
			workspaceId: workspaceId ?? null,
			...(cwd
				? await readCode(cwd, spec.args, runId)
				: {
						commit: null,
						dirty: null,
						tree: null,
						code: null,
						snapshot: null,
					}),
		};
	}

	private projectPath(projectId: string) {
		return this.db
			.select({ repoPath: projects.repoPath })
			.from(projects)
			.where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
			.get()?.repoPath;
	}

	/**
	 * One CPU run at a time on this machine. GPU runs start side by side on the
	 * GPUs they reserve. Another machine takes one run at a time.
	 */
	private advance() {
		this.advanceRemoteRuns();
		while (
			![...this.active.values()].some(
				({ usesGpu, place }) => !usesGpu && !place,
			)
		) {
			const next = this.nextQueued(false);
			if (!next) break;
			this.start(next);
		}
		void this.advanceGpuRuns();
	}

	private advanceRemoteRuns() {
		const busy = new Set(
			[...this.active.values()].flatMap(({ place }) =>
				place?.kind === "ssh" ? [place.machineId] : [],
			),
		);
		for (const next of this.startable()) {
			const { place } = next;
			if (!place || (place.kind === "ssh" && busy.has(place.machineId)))
				continue;
			if (this.start(next) && place.kind === "ssh") busy.add(place.machineId);
		}
	}

	private nextQueued(gpu: boolean, passed?: Set<string>) {
		return this.startable().find(
			({ id, spec, place }) =>
				!place && wantsGpu(spec) === gpu && !passed?.has(id),
		);
	}

	/** The queued runs that the disk of this machine has room for. */
	private startable() {
		if (!this.ready || this.stopped) return [];
		const queued = this.queuedRuns();
		clearTimeout(this.diskRetry);
		this.diskRetry = undefined;
		if (queued.length === 0) return [];
		const free = this.freeDiskBytes();
		const limits = this.limits();
		const fits = queued.filter(
			({ spec }) => free === null || free >= minFreeDiskGiB(spec, limits) * GIB,
		);
		if (fits.length < queued.length) {
			this.diskRetry = setTimeout(() => this.advance(), DISK_RETRY_MS);
			this.diskRetry.unref();
		}
		return fits;
	}

	private async advanceGpuRuns() {
		if (this.reservingGpus) return;
		this.reservingGpus = true;
		clearTimeout(this.gpuRetry);
		const retry = () => {
			this.gpuRetry = setTimeout(
				() => this.advance(),
				this.dependencies.gpuRetryMs ?? GPU_RETRY_MS,
			);
			this.gpuRetry.unref();
		};
		const passed = new Set<string>();
		try {
			for (
				let next = this.nextQueued(true, passed);
				next;
				next = this.nextQueued(true, passed)
			) {
				let gpus: GpuDevice[];
				try {
					gpus = await (this.dependencies.discoverGpus ?? discoverGpus)();
					this.gpusUnreadSince = undefined;
				} catch (error) {
					if (this.stopped) return;
					// One slow `nvidia-smi` must not end a night of queued runs.
					this.gpusUnreadSince ??= Date.now();
					const limit = this.dependencies.gpuReadLimitMs ?? GPU_READ_LIMIT_MS;
					if (Date.now() - this.gpusUnreadSince < limit) return retry();
					if (this.find(next.id)?.status === "queued")
						this.fail(next.id, error);
					continue;
				}
				let lease: GpuLease | null;
				try {
					lease = await (this.dependencies.reserveGpus ?? reserveGpus)(
						next.spec,
						gpus,
					);
				} catch (error) {
					if (this.stopped) return;
					if (this.find(next.id)?.status === "queued")
						this.fail(next.id, error);
					continue;
				}
				if (this.stopped || this.find(next.id)?.status !== "queued") {
					await lease?.release();
					continue;
				}
				if (!lease) {
					const isOldest = passed.size === 0;
					passed.add(next.id);
					if (isOldest && !this.letsOthersPass(next.id)) break;
					continue;
				}
				if (this.gpuWait?.id === next.id) this.gpuWait = undefined;
				if (!this.start(next, lease)) await lease.release();
			}
			this.gpusUnreadSince = undefined;
			if (passed.size > 0) retry();
		} catch (error) {
			if (!this.stopped)
				console.error("[anvil-runs] could not schedule GPU runs:", error);
		} finally {
			this.reservingGpus = false;
		}
	}

	/** Small runs that keep taking the free GPUs must not hold back a large one for good. */
	private letsOthersPass(id: string) {
		if (this.gpuWait?.id !== id) this.gpuWait = { id, since: Date.now() };
		const limit = this.dependencies.gpuOvertakeMs ?? GPU_OVERTAKE_MS;
		return Date.now() - this.gpuWait.since < limit;
	}

	private fail(id: string, error: unknown) {
		this.update(id, {
			status: "failed",
			logTail: error instanceof Error ? error.message : String(error),
			finishedAt: Date.now(),
		});
		this.notify(id, "failed");
	}

	private start(next: StoredRun, lease?: GpuLease) {
		try {
			const budgetMs = next.experimentId
				? experimentBudget(this.db, next.experimentId).msLeft
				: Number.POSITIVE_INFINITY;
			if (budgetMs <= 0) {
				this.update(next.id, { stopReason: "budget" });
				throw new Error("The experiment has no time left.");
			}
			const cwd = this.runFolder(next);
			if (next.place) {
				mkdirSync(join(this.outputRoot, next.id), {
					recursive: true,
					mode: 0o700,
				});
				if (next.place.kind === "provider") this.places.reserve(next);
				this.update(next.id, {
					status: "running",
					startedAt: Date.now(),
					// A rented machine gets its ID when it exists.
					...(next.place.kind === "ssh" && { remoteId: next.id }),
					assignedGpuIds: next.spec.gpuIds,
				});
				this.watch(next, this.remoteProcess(next, cwd), cwd, undefined);
				this.record(next, cwd);
				return true;
			}
			// Training needs the memory of the models in the playground.
			this.playground.free();
			const outputDir = join(this.outputRoot, next.id);
			const source = next.provenance?.exact ? join(outputDir, "source") : cwd;
			if (!existsSync(source))
				throw new Error("The code snapshot of this run is missing.");
			mkdirSync(outputDir, { recursive: true, mode: 0o700 });
			this.update(next.id, {
				status: "running",
				startedAt: Date.now(),
				assignedGpuIds: lease?.devices.map(({ index }) => index) ?? [],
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
					...pinnedRevisions(
						this.outputRoot,
						next.spec.resume?.runId ?? next.parentRunId,
						next.provenance?.shared,
					),
					CUDA_VISIBLE_DEVICES:
						lease?.devices.map(({ uuid }) => uuid).join(",") ?? "",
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
			this.watch(next, child, source, lease);
			void this.gpus.readings();
			this.record(next, cwd);
			return true;
		} catch (error) {
			this.fail(next.id, error);
			return false;
		}
	}

	/** The checkout that a run takes its code from. */
	private runFolder({ projectId, provenance }: StoredRun) {
		const workspaceId = provenance?.workspaceId ?? null;
		const cwd = workspaceId
			? findRunWorkspacePath(this.db, projectId, workspaceId)
			: this.projectPath(projectId);
		if (!cwd)
			throw new Error(
				"The project or workspace was removed before the run started.",
			);
		if (!existsSync(cwd))
			throw new Error(`The project folder does not exist: ${cwd}`);
		return cwd;
	}

	private record(run: StoredRun, cwd: string) {
		const recorded = this.recordStart(run, cwd)
			.catch((error) =>
				console.warn("[anvil-runs] could not record the run inputs:", error),
			)
			.finally(() => this.recording.delete(run.id));
		this.recording.set(run.id, recorded);
	}

	private remoteProcess(run: StoredRun, cwd: string): RemoteRunProcess {
		const { id } = run;
		const limits = this.limits();
		const maxMs = Math.min(
			Math.min(
				limits.maxRunMinutes,
				run.spec.limits?.maxMinutes ?? limits.maxRunMinutes,
			) * MINUTE_MS,
			run.experimentId
				? run.activeMs + experimentBudget(this.db, run.experimentId).msLeft
				: Number.POSITIVE_INFINITY,
		);
		return this.places.run(run, {
			cwd,
			outputRoot: this.outputRoot,
			localPython: this.pythonPath(),
			maxSeconds: maxMs / 1000,
			freeDiskBytes: () => this.freeDiskBytes(),
			hooks: {
				onContact: (lost) =>
					this.update(id, { contactLostAt: lost ? Date.now() : null }),
				onStarted: () => {},
				onElapsed: (ms) => {
					const active = this.active.get(id);
					if (active) active.activeMs = Math.max(active.activeMs, ms);
				},
				onActivity: () => {
					const active = this.active.get(id);
					if (active) active.hadOutput = true;
				},
				onTimeLimit: () => {
					const active = this.active.get(id);
					if (!active || active.cancelStatus || active.ended) return;
					active.cancelStatus = "failed";
					active.logTail += "[anvil] The run reached its time limit.\n";
					this.update(id, { stopReason: "time_limit" });
				},
				onEnvironment: (environment) => {
					const provenance = this.find(id)?.provenance;
					if (provenance)
						this.update(id, { provenance: { ...provenance, environment } });
				},
			},
		});
	}

	private freeDiskBytes() {
		const read = this.dependencies.freeDiskBytes ?? readFreeDiskBytes;
		return read(dirname(this.outputRoot));
	}

	private async recordStart(run: StoredRun, cwd: string) {
		if (!run.provenance) return;
		const { exact, tree, code: launched } = run.provenance;
		// Code can change while the run waits. Record the code that the run used.
		const waited = Date.now() - run.createdAt > QUEUE_WAIT_MS;
		// Another machine gets the code from the launch and reports its own Python.
		const [environment, data, code, machine] = await Promise.all([
			run.place ? undefined : readEnvironment(run.spec.command, cwd),
			// ANVIL: the script of an exact local run reads the saved copy.
			fingerprintData(
				run.spec.data ?? [],
				exact && !run.place ? join(this.outputRoot, run.id, "source") : cwd,
			),
			waited && !exact && !run.place
				? readCode(cwd, run.spec.args, run.id)
				: null,
			run.place ? undefined : readMachine(),
		]);
		if (this.stopped) return;
		this.update(run.id, {
			provenance: {
				...(this.find(run.id)?.provenance ?? run.provenance),
				...(code && {
					...code,
					changedSinceLaunch: launched
						? code.code !== launched
						: code.tree !== tree,
				}),
				...(environment !== undefined && { environment }),
				...(machine && { machine }),
				data,
			},
		});
	}

	private watch(
		run: StoredRun,
		child: RunProcess | RemoteRunProcess,
		cwd: string,
		lease: GpuLease | undefined,
	) {
		const { id, spec } = run;
		const place = remotePlace(run.place);
		const active: ActiveRun = {
			id,
			child,
			place,
			remote: "detach" in child ? child : undefined,
			logTail: run.logTail,
			logTruncated: run.logTruncated,
			lastTick: Date.now(),
			activeMs: run.activeMs,
			idleMs: 0,
			activity: "",
			hadOutput: false,
			usesGpu: wantsGpu(spec),
			lease,
			logMetrics: new LogMetrics(join(this.outputRoot, id)),
			stepTimes: new StepTimes(
				stepTimesFile(join(this.outputRoot, id)),
				() => readRunCurve(join(this.outputRoot, id)),
				run.activeMs,
			),
			cwd,
			startedAt: Date.now(),
		};
		const append = (chunk: string) => {
			if (this.active.get(id) !== active) return;
			active.hadOutput = true;
			active.logMetrics.read(chunk);
			active.logTail += chunk;
			if (active.logTail.length > LOG_TAIL_CHARS) {
				active.logTail = active.logTail.slice(-LOG_TAIL_CHARS);
				active.logTruncated = true;
			}
			active.logTimer ??= setTimeout(() => {
				active.logTimer = undefined;
				active.logMetrics.flush();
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
		child.once("close", (exitCode) => this.end(active, exitCode));
		// A detached grandchild can hold the output pipes open after the run ends.
		child.once("exit", (exitCode) => {
			setTimeout(() => this.end(active, exitCode), OUTPUT_DRAIN_MS).unref();
		});
		this.active.set(id, active);
		this.updateKeepAwake();
		lease?.compromised.addEventListener(
			"abort",
			() => {
				if (this.active.get(id) !== active) return;
				if (active.cancelStatus || active.ended) return;
				append("[anvil] Stopping the run: its GPU reservation was lost.\n");
				active.cancelStatus = "failed";
				this.update(id, { status: "canceling" });
				child.stdin.end();
			},
			{ once: true },
		);
		this.scheduleWatchdog(active, spec);
		try {
			const pids = [...this.active.values()].flatMap(
				({ child: { pid } }) => pid ?? [],
			);
			writeFileSync(this.supervisorPidFile, pids.join("\n"));
		} catch (error) {
			console.warn("[anvil-runs] could not save the supervisor pid:", error);
		}
	}

	private get watchdogMs() {
		return this.dependencies.watchdogMs ?? WATCHDOG_MS;
	}

	private scheduleWatchdog(active: ActiveRun, spec: RunSpec) {
		active.watchTimer = setTimeout(() => {
			void this.inspect(active, spec)
				.catch((error) =>
					console.error("[anvil-runs] could not check the run:", error),
				)
				.finally(() => {
					if (this.active.get(active.id) !== active) return;
					if (!active.cancelStatus && !active.ended)
						this.scheduleWatchdog(active, spec);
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
		// Another machine reports its own time, and a silent one does not count.
		if (active.remote) return active.remote.live ? elapsed : 0;
		active.activeMs += elapsed;
		return elapsed;
	}

	private async inspect(active: ActiveRun, spec: RunSpec) {
		const directory = join(this.outputRoot, active.id);
		const [activity, losses] = await Promise.all([
			readRunActivity(directory),
			spec.limits?.stopOnDivergence === false
				? []
				: readTrainingLosses(directory),
		]);
		if (this.active.get(active.id) !== active) return;
		if (active.cancelStatus || active.ended) return;
		const elapsed = this.countTime(active);
		const progressed = active.hadOutput || activity !== active.activity;
		active.idleMs = progressed ? 0 : active.idleMs + elapsed;
		active.activity = activity;
		active.hadOutput = false;
		active.firstLoss ??= losses.find(Number.isFinite);
		this.update(active.id, { activeMs: active.activeMs });
		void active.stepTimes.note(active.activeMs);
		const experimentId = this.find(active.id)?.experimentId;
		const limits = this.limits();
		const stop = findStopReason({
			activeMs: active.activeMs,
			// Runs of one experiment can overlap, so read what they all used so far.
			budgetMs: experimentId
				? active.activeMs + experimentBudget(this.db, experimentId).msLeft
				: Number.POSITIVE_INFINITY,
			maxMs:
				Math.min(
					limits.maxRunMinutes,
					spec.limits?.maxMinutes ?? limits.maxRunMinutes,
				) * MINUTE_MS,
			idleMs: active.idleMs,
			stallMs: (spec.limits?.stallMinutes ?? limits.stallMinutes) * MINUTE_MS,
			divergence: findDivergence(losses, active.firstLoss),
			// A remote run writes there, and its results wait for room here.
			freeDiskBytes: active.remote ? null : this.freeDiskBytes(),
			minFreeDiskBytes: minFreeDiskGiB(spec, limits) * GIB,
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

	/** Keeps the checkpoints of the script before the next run can write over them. */
	private end(active: ActiveRun, exitCode: number | null) {
		if (this.active.get(active.id) !== active || active.ended) return;
		const finishedAt = Date.now();
		active.ended = { exitCode, finishedAt };
		clearTimeout(active.watchTimer);
		this.countTime(active);
		active.logMetrics.end();
		void active.stepTimes.note(active.activeMs);
		const runDir = join(this.outputRoot, active.id);
		// A remote run brings back its own checkpoints.
		const { found, notes } = active.remote
			? { found: [], notes: [] }
			: this.search(active, active.cwd, active.startedAt);
		active.logTail += notes.join("");
		const { keepLastCheckpoints } = this.limits();
		if (found.length === 0 && keepLastCheckpoints === 0) {
			this.finish(active, exitCode, finishedAt);
			return;
		}
		void (async () => {
			if (found.length > 0) active.logTail += await this.keep(runDir, found);
			// While the run still counts as active, nothing new can start from it.
			if (keepLastCheckpoints > 0 && !this.stopped)
				active.logTail += await this.prune(active.id, keepLastCheckpoints);
		})()
			.catch((error) =>
				console.error("[anvil-runs] could not keep the checkpoints:", error),
			)
			.finally(() => this.finish(active, exitCode, finishedAt));
	}

	private async keep(runDir: string, found: FoundCheckpoint[]) {
		const free = this.freeDiskBytes();
		const reserve = (this.limits().minFreeDiskGiB * GIB) / 2;
		const kept = await keepCheckpoints(
			runDir,
			found,
			free === null ? null : free - reserve,
		);
		return kept.length === found.length
			? `[anvil] Saved ${kept.length} checkpoint(s) with the run.\n`
			: `[anvil] Saved ${kept.length} of ${found.length} checkpoints with the run. The others stay in the project folder because the disk is almost full or a checkpoint of that name is there.\n`;
	}

	private async prune(id: string, keepLast: number) {
		const { removed, unscored } = await pruneCheckpoints(
			join(this.outputRoot, id),
			{
				keepLast,
				marks: () => this.marks(id),
				isNeeded: (name) => Boolean(this.dependent(id, name)),
			},
		);
		if (unscored)
			return "[anvil] Kept every checkpoint: none has a validation score, so Anvil cannot tell which is best.\n";
		return removed.length > 0
			? `[anvil] Removed ${removed.length} old checkpoint(s), as set in Limits: ${newestFirst(
					removed.map((name) => ({ name, updatedAt: 0 })),
				)
					.map(({ name }) => name)
					.join(", ")}\n`
			: "";
	}

	private finish(
		active: ActiveRun,
		exitCode: number | null,
		finishedAt = Date.now(),
		searchedAt = finishedAt,
	) {
		if (this.active.get(active.id) !== active) return;
		clearTimeout(active.logTimer);
		clearTimeout(active.watchTimer);
		if (!active.ended) this.countTime(active);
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
				contactLostAt: null,
				// An interrupted script can still be writing. The next start looks.
				...(status !== "interrupted" && {
					checkpointsSearchedAt: searchedAt,
				}),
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
		this.active.delete(active.id);
		if (!this.stopped) this.updateKeepAwake();
		void active.lease?.release();
		this.notify(active.id, status, active.canceledBy);
		this.advance();
	}

	/** A message that cannot be saved must not stop the queue. */
	private notify(id: string, status: AgentNoticeStatus, by?: Canceler) {
		try {
			this.sendNotice(id, status, by);
		} catch (error) {
			console.warn("[anvil-runs] could not save the agent's message:", error);
		}
	}

	private sendNotice(id: string, status: AgentNoticeStatus, by?: Canceler) {
		const run = this.db
			.select()
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.id, id))
			.get();
		if (!run?.notify || !this.dependencies.notifyAgent) return;
		const budget =
			run.experimentId && experimentBudget(this.db, run.experimentId);
		this.dependencies.notifyAgent(run.notify, {
			id,
			name: run.spec.name,
			status,
			canceledBy: by,
			stopReason: run.stopReason,
			...(budget &&
				run.experimentId && {
					experiment: {
						id: run.experimentId,
						runsLeft: budget.runsLeft,
						minutesLeft: Math.floor(budget.msLeft / MINUTE_MS),
					},
				}),
		});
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
