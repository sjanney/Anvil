import { rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
	cancelableRunStatuses,
	isActiveRun,
	isDatasetFile,
	isUnfinishedRun,
	type RunLabels,
	type TrainingLimits,
} from "@anvil/core";
import { and, eq, isNull, sql } from "drizzle-orm";
import { anvilTrainingRuns, type HostDb } from "../../db";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import { AnvilPlaces, type PlacesDependencies } from "../anvil-places/places";
import { pythonVersion, readTrainingCompute } from "./compute";
import { checkDataset } from "./dataset-check";
import { AnvilExperiments, experimentBudget } from "./experiments";
import { type discoverGpus, reserveGpus } from "./gpu";
import { GpuMonitor } from "./gpu-monitor";
import { HubDownloads } from "./hugging-face";
import type { KeepAwake } from "./keep-awake";
import type { ModelSource } from "./local-model";
import { LocalPlayground } from "./local-playground";
import { startRunProcess } from "./local-process";
import type { AgentNotice } from "./notify-agent";
import type { ProjectFolders, RunTarget } from "./project-folders";
import { deleteSnapshot } from "./reproducibility";
import { ResultUploads } from "./result-upload";
import { RunCheckpoints } from "./run-checkpoints";
import { RunChecks } from "./run-checks";
import { RunCode } from "./run-code";
import { createRunContext, type RunContext } from "./run-context";
import { RunInputs } from "./run-inputs";
import { RunLauncher } from "./run-launcher";
import { mentionsModel } from "./run-mentions";
import { RunNotices } from "./run-notices";
import { RunOutputs } from "./run-outputs";
import type { RunProcess } from "./run-process";
import { RunProposals } from "./run-proposals";
import { type QueueTiming, RunQueue } from "./run-queue";
import { RunRecovery } from "./run-recovery";
import { RunResults } from "./run-results";
import { RunStorage } from "./run-storage";
import type { StoredRun } from "./run-store";
import { RunSupervisor } from "./run-supervisor";
import { StrayCheckpoints } from "./stray-checkpoints";
import { AnvilTestSets } from "./test-sets";
import { TrainingError } from "./training-error";
import { TrainingSetup } from "./training-setup";

const COMPUTE_CACHE_MS = 5000;

export interface AnvilRunsDependencies extends QueueTiming {
	freeDiskBytes?: (path: string) => number | null;
	watchdogMs?: number;
	discoverGpus?: typeof discoverGpus;
	reserveGpus?: typeof reserveGpus;
	notifyAgent?: (agent: TerminalAgentBinding, notice: AgentNotice) => void;
	places?: PlacesDependencies;
	/** Without it, the computer can go to sleep during a run. */
	keepAwake?: KeepAwake;
}

/**
 * The training runtime of this host. It connects the parts and holds what needs
 * more than one of them. Everything else is in the part that it belongs to:
 *
 * - `launcher`, `proposals` and `checks` decide which runs may wait.
 * - `queue` decides which run starts next, and `supervisor` runs it.
 * - `recovery` takes over the runs of an earlier host.
 * - `checkpoints`, `outputs`, `code`, `results` and `storage` read what runs left.
 */
export class AnvilRuns {
	readonly modelDownloads = new HubDownloads();
	readonly uploads = new ResultUploads();
	readonly playground = new LocalPlayground();
	readonly trainingSetup: TrainingSetup;
	readonly experiments: AnvilExperiments;
	readonly testSets: AnvilTestSets;
	readonly places: AnvilPlaces;
	readonly folders: ProjectFolders;
	readonly checks: RunChecks;
	readonly checkpoints: RunCheckpoints;
	readonly outputs: RunOutputs;
	readonly code: RunCode;
	readonly results: RunResults;
	readonly storage: RunStorage;
	readonly launcher: RunLauncher;
	readonly proposals: RunProposals;

	private readonly context: RunContext;
	private readonly inputs: RunInputs;
	private readonly notices: RunNotices;
	private readonly supervisor: RunSupervisor;
	private readonly runQueue: RunQueue;
	private readonly recovery: RunRecovery;
	private readonly gpus = new GpuMonitor(() => this.hasLocalActive());
	private computeProbe:
		| { expiresAt: number; result: ReturnType<typeof readTrainingCompute> }
		| undefined;

	constructor(
		db: HostDb,
		private readonly outputRoot: string,
		startProcess: (
			...args: Parameters<typeof startRunProcess>
		) => RunProcess = startRunProcess,
		environmentReady?: Promise<unknown>,
		dependencies: AnvilRunsDependencies = {},
	) {
		const context = createRunContext(db, outputRoot, {
			...dependencies,
			liveLog: (id) => this.supervisor.log(id),
		});
		this.context = context;
		this.folders = context.folders;
		const onQueued = () => this.runQueue.advance();

		this.places = new AnvilPlaces(db, dependencies.places);
		this.testSets = new AnvilTestSets(db);
		this.experiments = new AnvilExperiments(
			db,
			outputRoot,
			(id, by) => this.cancel(id, by),
			this.testSets,
		);
		this.trainingSetup = new TrainingSetup(
			join(dirname(outputRoot), "training-python"),
			(python) => this.setPythonPath(python),
		);

		const strays = new StrayCheckpoints(context);
		this.inputs = new RunInputs(context);
		this.notices = new RunNotices(context, (agent, notice) =>
			dependencies.notifyAgent?.(agent, notice),
		);
		this.checkpoints = new RunCheckpoints(context);
		this.outputs = new RunOutputs(context);
		this.code = new RunCode(context, this.outputs);
		this.storage = new RunStorage(context);
		this.results = new RunResults(
			context,
			this.outputs,
			this.experiments,
			this.uploads,
		);

		this.checks = new RunChecks(context, this.checkpoints, this.places);
		this.launcher = new RunLauncher(context, {
			checks: this.checks,
			checkpoints: this.checkpoints,
			code: this.code,
			inputs: this.inputs,
			results: this.results,
			settled: (id) => this.recovery.settled(id),
			onQueued,
		});
		this.proposals = new RunProposals(context, {
			checks: this.checks,
			code: this.code,
			notices: this.notices,
			onQueued,
		});

		this.supervisor = new RunSupervisor(context, {
			places: this.places,
			checkpoints: this.checkpoints,
			strays,
			inputs: this.inputs,
			notices: this.notices,
			gpus: this.gpus,
			playground: this.playground,
			startProcess,
			keepAwake: dependencies.keepAwake,
			watchdogMs: dependencies.watchdogMs,
			onEnded: onQueued,
		});
		this.runQueue = new RunQueue(
			context,
			this.supervisor,
			dependencies.reserveGpus ?? reserveGpus,
			dependencies,
		);
		this.recovery = new RunRecovery(context, this.notices, strays, () => {
			this.supervisor.reattach();
			this.places.start();
			this.runQueue.open();
		});
		this.recovery.start(environmentReady);
	}

	/** Local trainers get a request to stop, and remote ones go on. */
	async stop() {
		this.recovery.stop();
		this.inputs.stop();
		this.playground.stop();
		this.modelDownloads.stop();
		this.uploads.stop();
		this.trainingSetup.cancel();
		this.gpus.stop();
		this.places.stop();
		this.runQueue.stop();
		this.supervisor.stop();
	}

	list(limit?: number, withPinned?: boolean) {
		return this.context.store.list(limit, withPinned);
	}

	find(id: string) {
		return this.context.store.find(id);
	}

	enqueue(...args: Parameters<RunLauncher["enqueue"]>) {
		return this.launcher.enqueue(...args);
	}

	queue() {
		return this.runQueue.state();
	}

	hasLocalActive() {
		return this.supervisor.hasLocal();
	}

	limits() {
		return this.context.settings.limits();
	}

	setLimits(changes: Partial<TrainingLimits>) {
		this.context.settings.setLimits(changes);
		this.supervisor.updateKeepAwake();
		this.runQueue.advance();
		return this.limits();
	}

	pythonPath() {
		return this.context.settings.pythonPath();
	}

	async setPythonPath(interpreter: string | null) {
		if (interpreter && !(await pythonVersion(interpreter))) return false;
		this.context.settings.setPythonPath(interpreter);
		this.computeProbe = undefined;
		return true;
	}

	compute() {
		const now = Date.now();
		if (!this.computeProbe || this.computeProbe.expiresAt <= now) {
			this.computeProbe = {
				expiresAt: now + COMPUTE_CACHE_MS,
				result: readTrainingCompute(
					dirname(this.outputRoot),
					this.context.settings.python(),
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

	/** Without a request, the queue hides NVIDIA GPUs from the script. */
	async evaluationGpuCount(source: ModelSource) {
		if (source.tiny) return undefined;
		const gpus = await this.context.discoverGpus().catch(() => []);
		return gpus.length > 0 ? 1 : undefined;
	}

	checkDataset(target: RunTarget, dataset: string) {
		const cwd =
			this.folders.find(target) ??
			this.folders.requireProject(target.projectId);
		const found = isDatasetFile(dataset)
			? this.folders.findData(target, dataset)
			: dataset;
		if (!found)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`The dataset file does not exist: ${dataset}. Give a path relative to the project, or a full path.`,
			);
		return checkDataset(found, {
			interpreter: this.pythonPath() ?? undefined,
			cwd,
		});
	}

	note(id: string, notes: { hypothesis?: string; conclusion?: string }) {
		return this.change(id, notes);
	}

	label(id: string, { name, tags, pinned, archived }: RunLabels) {
		const run = this.context.store.require(id);
		if (archived && run.finishedAt === null)
			throw new TrainingError(
				"CONFLICT",
				"This run has not ended. Cancel it, or wait until it ends.",
			);
		const since = (isOn: boolean | undefined) =>
			isOn === undefined ? undefined : isOn ? Date.now() : null;
		return this.change(id, {
			// The name is not part of the setup, so comparisons stay the same.
			spec: name === undefined ? undefined : { ...run.spec, name },
			tags,
			pinnedAt: since(pinned),
			archivedAt: since(archived),
		});
	}

	private change(id: string, values: Partial<StoredRun>) {
		const { store } = this.context;
		store.require(id);
		if (Object.values(values).some((value) => value !== undefined))
			store.update(id, values);
		return store.require(id);
	}

	/** An agent that cancels its own run, `by` its terminal, needs no message about it. */
	cancel(id: string, by?: string) {
		const { store } = this.context;
		const canceledBy = by ? "agent" : "user";
		if (by)
			store.updateWhere(
				and(
					eq(anvilTrainingRuns.id, id),
					sql`json_extract(${anvilTrainingRuns.notify}, '$.terminalId') = ${by}`,
				),
				{ notify: null },
			);
		if (store.find(id)?.status === "queued") {
			store.update(id, { status: "canceled", finishedAt: Date.now() });
			this.notices.ended(id, "canceled", canceledBy);
		}
		this.supervisor.cancel(id, canceledBy);
		return store.find(id);
	}

	cancelProject(projectId: string) {
		const { store } = this.context;
		store.updateWhere(
			and(
				eq(anvilTrainingRuns.projectId, projectId),
				isNull(anvilTrainingRuns.finishedAt),
			),
			{ notify: null },
		);
		this.experiments.stopProject(projectId);
		for (const id of store.idsWith(cancelableRunStatuses, projectId))
			this.cancel(id);
		this.proposals.declineProject(projectId);
	}

	/** Removes an ended run with its files and its code snapshot. */
	async remove(id: string) {
		const { db, store } = this.context;
		const run = store.require(id);
		const refuse = (message: string) =>
			new TrainingError("PRECONDITION_FAILED", message);
		if (isUnfinishedRun(run.status))
			throw refuse("Wait for the run to end before you delete it.");
		if (this.uploads.isActive(id))
			throw refuse("Wait for the upload to end before you delete this run.");
		if (run.experimentId && experimentBudget(db, run.experimentId).active)
			throw refuse(
				"This run is part of an active experiment. End the experiment first.",
			);
		await this.recovery.settled(id);
		await this.recovery.copies();
		this.checkpoints.assertNotNeeded(id);
		await rm(store.path(id), { recursive: true, force: true });
		const cwd = this.folders.project(run.projectId);
		if (cwd) await deleteSnapshot(cwd, id);
		store.delete(id);
		this.outputs.forget(id);
		if (run.place?.kind === "ssh")
			void this.places.machines.deleteRunFolder(run.place.machineId, id);
		this.runQueue.advance();
	}

	async removeCheckpoint(id: string, name: string) {
		if (isActiveRun(this.context.store.require(id).status))
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Wait for the run to end before you delete its checkpoints.",
			);
		await this.recovery.settled(id);
		await this.checkpoints.remove(id, name);
		this.runQueue.advance();
	}

	/** Keeps the best and the last checkpoint of each ended run. With `onlyList`, counts the others. */
	async removeOldCheckpoints({ onlyList }: { onlyList: boolean }) {
		const total = await this.checkpoints.removeOld({ onlyList });
		if (!onlyList) this.runQueue.advance();
		return total;
	}

	/** Removes a downloaded model. False while it downloads. */
	async removeModel(model: string) {
		const mentions = mentionsModel(model);
		const user = this.context.store.unfinished().find(
			({ spec, configuration, place }) =>
				// Another machine has its own copy.
				!place && (configuration?.model === model || mentions(spec)),
		);
		if (user)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`The run "${user.spec.name}" uses this model. Wait for it to end, or cancel it.`,
			);
		return this.modelDownloads.remove(model, this.pythonPath() ?? undefined);
	}
}
