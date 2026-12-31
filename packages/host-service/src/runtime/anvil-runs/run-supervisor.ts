import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import {
	activeRunStatuses,
	GIB,
	MINUTE_MS,
	minFreeDiskGiB,
	type RunSpec,
	type RunStopReason,
	runTimeLimit,
	wantsGpu,
} from "@anvil/core";
import { and, inArray, isNotNull } from "drizzle-orm";
import { anvilTrainingRuns } from "../../db";
import {
	type AnvilPlaces,
	type RemotePlace,
	remotePlace,
} from "../anvil-places/places";
import { readRunCurve } from "./artifacts";
import { experimentBudget } from "./experiments";
import type { GpuLease } from "./gpu";
import type { GpuMonitor } from "./gpu-monitor";
import type { KeepAwake } from "./keep-awake";
import type { LocalPlayground } from "./local-playground";
import type { startRunProcess } from "./local-process";
import { LogMetrics } from "./log-metrics";
import type { Canceler } from "./notify-agent";
import { pinnedRevisions } from "./reproducibility";
import type { RunCheckpoints } from "./run-checkpoints";
import type { RunContext } from "./run-context";
import type { RunInputs } from "./run-inputs";
import { appendLog } from "./run-log";
import type { RunNotices } from "./run-notices";
import type { RemoteRunProcess, RunProcess } from "./run-process";
import { OUTPUT_DRAIN_MS, SEARCH_PENDING } from "./run-recovery";
import type { StoredRun } from "./run-store";
import { StepTimes, stepTimesFile } from "./step-times";
import type { StrayCheckpoints } from "./stray-checkpoints";
import { saveSupervisors } from "./supervisor-pids";
import {
	findDivergence,
	findStopReason,
	readRunActivity,
	readTrainingLosses,
} from "./watchdog";

const LOG_FLUSH_MS = 1000;
const SAVE_RETRY_MS = 5000;
const WATCHDOG_MS = 15_000;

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

export interface SupervisorOptions {
	places: AnvilPlaces;
	checkpoints: RunCheckpoints;
	strays: StrayCheckpoints;
	inputs: RunInputs;
	notices: RunNotices;
	gpus: GpuMonitor;
	playground: LocalPlayground;
	startProcess: (...args: Parameters<typeof startRunProcess>) => RunProcess;
	/** Without it, the computer can go to sleep during a run. */
	keepAwake?: KeepAwake;
	watchdogMs?: number;
	/** Makes room for the next run in the queue. */
	onEnded: () => void;
}

/** Starts the processes of runs, watches them, and saves how they end. */
export class RunSupervisor {
	private readonly active = new Map<string, ActiveRun>();
	private stopped = false;

	constructor(
		private readonly context: RunContext,
		private readonly options: SupervisorOptions,
	) {}

	/** The log of a run that trains now. */
	log(id: string) {
		const active = this.active.get(id);
		return (
			active && {
				logTail: active.logTail,
				logTruncated: active.logTruncated,
			}
		);
	}

	hasLocal() {
		return this.some(({ place }) => !place);
	}

	hasLocalCpu() {
		return this.some(({ place, usesGpu }) => !place && !usesGpu);
	}

	/** The user's own machines that train now. */
	busyMachines() {
		return new Set(
			[...this.active.values()].flatMap(({ place }) =>
				place?.kind === "ssh" ? [place.machineId] : [],
			),
		);
	}

	private some(test: (active: ActiveRun) => boolean) {
		return [...this.active.values()].some(test);
	}

	/** A run on the user's own machine goes on without this computer. */
	updateKeepAwake() {
		const { keepAwake } = this.options;
		if (!this.context.settings.limits().keepAwake) return keepAwake?.stop();
		keepAwake?.set(this.some(({ place }) => place?.kind !== "ssh"));
	}

	/** False when the run could not start, which its log then says. */
	start(run: StoredRun, lease?: GpuLease) {
		try {
			this.assertHasTime(run);
			const cwd = this.context.folders.source(run);
			if (run.place) this.startRemote(run, cwd);
			else this.startLocal(run, cwd, lease);
			this.options.inputs.record(run, cwd);
			return true;
		} catch (error) {
			this.fail(run.id, error);
			return false;
		}
	}

	private assertHasTime({ id, experimentId }: StoredRun) {
		if (!experimentId) return;
		if (experimentBudget(this.context.db, experimentId).msLeft > 0) return;
		this.context.store.update(id, { stopReason: "budget" });
		throw new Error("The experiment has no time left.");
	}

	private startRemote(run: StoredRun, cwd: string) {
		const { store } = this.context;
		mkdirSync(store.path(run.id), { recursive: true, mode: 0o700 });
		if (run.place?.kind === "provider") this.options.places.reserve(run);
		store.update(run.id, {
			status: "running",
			startedAt: Date.now(),
			// A rented machine gets its ID when it exists.
			...(run.place?.kind === "ssh" && { remoteId: run.id }),
			assignedGpuIds: run.spec.gpuIds,
		});
		this.watch(run, this.remoteProcess(run, cwd), cwd);
	}

	private startLocal(run: StoredRun, cwd: string, lease?: GpuLease) {
		const { store, outputRoot } = this.context;
		const { spec, provenance } = run;
		// Training needs the memory of the models in the playground.
		this.options.playground.free();
		const outputDir = store.path(run.id);
		const source = provenance?.exact ? store.path(run.id, "source") : cwd;
		if (!existsSync(source))
			throw new Error("The code snapshot of this run is missing.");
		mkdirSync(outputDir, { recursive: true, mode: 0o700 });
		store.update(run.id, {
			status: "running",
			startedAt: Date.now(),
			assignedGpuIds: lease?.devices.map(({ index }) => index) ?? [],
		});
		// A virtual environment is not in the snapshot, so find it in the checkout.
		const command =
			provenance?.exact && spec.command.includes("/")
				? resolve(cwd, spec.command)
				: spec.command;
		const child = this.options.startProcess(
			{ ...spec, command },
			source,
			outputDir,
			run.configuration,
			{
				ANVIL_PROJECT_DIR: cwd,
				...pinnedRevisions(
					outputRoot,
					spec.resume?.runId ?? run.parentRunId,
					provenance?.shared,
				),
				CUDA_VISIBLE_DEVICES:
					lease?.devices.map(({ uuid }) => uuid).join(",") ?? "",
				...(spec.resume && {
					ANVIL_RESUME_FROM: store.path(
						spec.resume.runId,
						"checkpoints",
						spec.resume.checkpoint,
					),
				}),
			},
		);
		this.watch(run, child, source, lease);
		void this.options.gpus.readings();
	}

	/** Finds the runs that went on at other machines while no host was there. */
	reattach() {
		const { store } = this.context;
		const unfinished = store.where(
			and(
				inArray(anvilTrainingRuns.status, activeRunStatuses),
				isNotNull(anvilTrainingRuns.place),
			),
		);
		for (const run of unfinished) {
			try {
				const cwd = this.sourceIfAny(run);
				this.watch(run, this.remoteProcess(run, cwd), cwd);
			} catch (error) {
				this.fail(run.id, error);
				continue;
			}
			const active = this.active.get(run.id);
			if (active && run.status === "canceling")
				this.askToStop(active, run.stopReason ? "failed" : "canceled");
		}
	}

	/** Only a remote run that has not started yet needs the checkout. */
	private sourceIfAny(run: StoredRun) {
		try {
			return this.context.folders.source(run);
		} catch {
			return "";
		}
	}

	private remoteProcess(run: StoredRun, cwd: string): RemoteRunProcess {
		const { id } = run;
		const { store, settings, outputRoot, freeDiskBytes } = this.context;
		const maxMs = Math.min(
			runTimeLimit(run.spec, settings.limits()) * MINUTE_MS,
			this.budgetMs(run.experimentId, run.activeMs),
		);
		return this.options.places.run(run, {
			cwd,
			outputRoot,
			localPython: settings.pythonPath(),
			maxSeconds: maxMs / 1000,
			freeDiskBytes,
			hooks: {
				onContact: (lost) =>
					store.update(id, { contactLostAt: lost ? Date.now() : null }),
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
					appendLog(active, "[anvil] The run reached its time limit.\n");
					store.update(id, { stopReason: "time_limit" });
				},
				onEnvironment: (environment) => {
					const provenance = store.find(id)?.provenance;
					if (provenance)
						store.update(id, { provenance: { ...provenance, environment } });
				},
			},
		});
	}

	/** The active time at which the experiment of a run has none left. */
	private budgetMs(experimentId: string | null | undefined, activeMs: number) {
		// Runs of one experiment can overlap, so read what they all used so far.
		return experimentId
			? activeMs + experimentBudget(this.context.db, experimentId).msLeft
			: Number.POSITIVE_INFINITY;
	}

	private watch(
		run: StoredRun,
		child: RunProcess | RemoteRunProcess,
		cwd: string,
		lease?: GpuLease,
	) {
		const { id, spec } = run;
		const { store, outputRoot } = this.context;
		const runDir = store.path(id);
		const active: ActiveRun = {
			id,
			child,
			place: remotePlace(run.place),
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
			logMetrics: new LogMetrics(runDir),
			stepTimes: new StepTimes(
				stepTimesFile(runDir),
				() => readRunCurve(runDir),
				run.activeMs,
			),
			cwd,
			startedAt: Date.now(),
		};
		const append = (chunk: string) => {
			if (!this.isActive(active)) return;
			active.hadOutput = true;
			active.logMetrics.read(chunk);
			appendLog(active, chunk);
			active.logTimer ??= setTimeout(() => {
				active.logTimer = undefined;
				active.logMetrics.flush();
				store.update(id, {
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
				if (!this.isActive(active) || active.cancelStatus || active.ended)
					return;
				append("[anvil] Stopping the run: its GPU reservation was lost.\n");
				store.update(id, { status: "canceling" });
				this.askToStop(active, "failed");
			},
			{ once: true },
		);
		this.scheduleWatchdog(active, spec);
		saveSupervisors(
			outputRoot,
			[...this.active.values()].flatMap(({ child: { pid } }) => pid ?? []),
		);
	}

	/** False when the run ended, or when another process took its place. */
	private isActive(active: ActiveRun) {
		return this.active.get(active.id) === active;
	}

	private askToStop(
		active: ActiveRun,
		status: NonNullable<ActiveRun["cancelStatus"]>,
	) {
		active.cancelStatus = status;
		active.child.stdin.end();
	}

	private get watchdogMs() {
		return this.options.watchdogMs ?? WATCHDOG_MS;
	}

	private scheduleWatchdog(active: ActiveRun, spec: RunSpec) {
		active.watchTimer = setTimeout(() => {
			void this.inspect(active, spec)
				.catch((error) =>
					console.error("[anvil-runs] could not check the run:", error),
				)
				.finally(() => {
					if (!this.isActive(active)) return;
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
		const { store, settings, freeDiskBytes } = this.context;
		const directory = store.path(active.id);
		const [activity, losses] = await Promise.all([
			readRunActivity(directory),
			spec.limits?.stopOnDivergence === false
				? []
				: readTrainingLosses(directory),
		]);
		if (!this.isActive(active) || active.cancelStatus || active.ended) return;
		const elapsed = this.countTime(active);
		const progressed = active.hadOutput || activity !== active.activity;
		active.idleMs = progressed ? 0 : active.idleMs + elapsed;
		active.activity = activity;
		active.hadOutput = false;
		active.firstLoss ??= losses.find(Number.isFinite);
		store.update(active.id, { activeMs: active.activeMs });
		void active.stepTimes.note(active.activeMs);
		const limits = settings.limits();
		const stop = findStopReason({
			activeMs: active.activeMs,
			budgetMs: this.budgetMs(
				store.find(active.id)?.experimentId,
				active.activeMs,
			),
			maxMs: runTimeLimit(spec, limits) * MINUTE_MS,
			idleMs: active.idleMs,
			stallMs: (spec.limits?.stallMinutes ?? limits.stallMinutes) * MINUTE_MS,
			divergence: findDivergence(losses, active.firstLoss),
			// A remote run writes there, and its results wait for room here.
			freeDiskBytes: active.remote ? null : freeDiskBytes(),
			minFreeDiskBytes: minFreeDiskGiB(spec, limits) * GIB,
		});
		if (stop) this.stopForReason(active, stop.reason, stop.message);
	}

	private stopForReason(
		active: ActiveRun,
		stopReason: RunStopReason,
		message: string,
	) {
		appendLog(active, `[anvil] Stopping the run: ${message}.\n`);
		this.context.store.update(active.id, { status: "canceling", stopReason });
		this.askToStop(active, "failed");
	}

	/** Asks an active run to stop. A second request gives up on a silent machine. */
	cancel(id: string, canceledBy: Canceler) {
		const active = this.active.get(id);
		// The script ended by itself, so its own result counts.
		if (!active || active.ended) return;
		const { store } = this.context;
		if (!active.cancelStatus) {
			active.canceledBy = canceledBy;
			store.update(id, { status: "canceling" });
			this.askToStop(active, "canceled");
		} else if (active.remote && store.find(id)?.contactLostAt) {
			active.remote.abandon();
		}
	}

	/** Keeps the checkpoints of the script before the next run can write over them. */
	private end(active: ActiveRun, exitCode: number | null) {
		if (!this.isActive(active) || active.ended) return;
		const { checkpoints, strays } = this.options;
		const finishedAt = Date.now();
		active.ended = { exitCode, finishedAt };
		clearTimeout(active.watchTimer);
		this.countTime(active);
		active.logMetrics.end();
		void active.stepTimes.note(active.activeMs);
		// A remote run brings back its own checkpoints.
		const { found, notes } = active.remote
			? { found: [], notes: [] }
			: strays.search(active.id, active.cwd, active.startedAt);
		appendLog(active, notes.join(""));
		const { keepLastCheckpoints } = this.context.settings.limits();
		if (found.length === 0 && keepLastCheckpoints === 0) {
			this.finish(active, exitCode, finishedAt);
			return;
		}
		void (async () => {
			if (found.length > 0)
				appendLog(active, await strays.keep(active.id, found));
			// While the run still counts as active, nothing new can start from it.
			if (keepLastCheckpoints > 0 && !this.stopped)
				appendLog(
					active,
					await checkpoints.pruneEnded(active.id, keepLastCheckpoints),
				);
		})()
			.catch((error) =>
				console.error("[anvil-runs] could not keep the checkpoints:", error),
			)
			.finally(() => this.finish(active, exitCode, finishedAt));
	}

	private finish(
		active: ActiveRun,
		exitCode: number | null,
		finishedAt = Date.now(),
		searchedAt = finishedAt,
	) {
		if (!this.isActive(active)) return;
		clearTimeout(active.logTimer);
		clearTimeout(active.watchTimer);
		if (!active.ended) this.countTime(active);
		const status =
			active.cancelStatus ?? (exitCode === 0 ? "succeeded" : "failed");
		try {
			this.context.store.update(active.id, {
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
		this.options.notices.ended(active.id, status, active.canceledBy);
		this.options.onEnded();
	}

	/** Ends a run that did not start. */
	fail(id: string, error: unknown) {
		this.context.store.update(id, {
			status: "failed",
			logTail: error instanceof Error ? error.message : String(error),
			finishedAt: Date.now(),
		});
		this.options.notices.ended(id, "failed");
	}

	/** The process outlives the host, so shutdown does not wait for the trainer. */
	stop() {
		this.stopped = true;
		this.options.keepAwake?.stop();
		for (const active of [...this.active.values()]) {
			if (active.ended) {
				const { exitCode, finishedAt } = active.ended;
				this.finish(active, exitCode, finishedAt, SEARCH_PENDING);
			} else if (active.remote) {
				this.letGo(active, active.remote);
			} else {
				clearTimeout(active.logTimer);
				this.askToStop(active, active.cancelStatus ?? "interrupted");
				this.finish(active, null);
			}
		}
	}

	/** A run on another machine goes on. The next start of the host finds it. */
	private letGo(active: ActiveRun, remote: RemoteRunProcess) {
		clearTimeout(active.logTimer);
		clearTimeout(active.watchTimer);
		remote.detach();
		active.logMetrics.flush();
		this.context.store.update(active.id, {
			logTail: active.logTail,
			logTruncated: active.logTruncated,
			activeMs: active.activeMs,
		});
		this.active.delete(active.id);
	}
}
