import { join } from "node:path";
import type {
	ProviderId,
	ProviderStatus,
	RunPlace,
	RunSpec,
} from "@anvil/core";
import { paidMachineMinutes, providerIds } from "@anvil/core";
import type { anvilTrainingRuns, HostDb } from "../../db";
import type { RemoteRunProcess } from "../anvil-runs/run-process";
import { TrainingError } from "../anvil-runs/training-error";
import { buildJob } from "./job";
import { AnvilMachines } from "./machines";
import type { CloudProvider } from "./provider";
import {
	DEFAULT_REMOTE_TIMING,
	type RemoteHooks,
	type RemoteMachine,
	RemoteRun,
	type RemoteTiming,
} from "./remote-run";
import { Runpod, type RunpodSettings } from "./runpod";
import { type SecretStore, systemSecrets } from "./secrets";
import type { SshSettings } from "./shell";
import { AnvilSpending } from "./spending";

export interface PlacesDependencies {
	ssh?: SshSettings;
	timing?: Partial<RemoteTiming>;
	secrets?: SecretStore;
	runpod?: RunpodSettings;
	/** Stands in for Runpod. */
	cloud?: CloudProvider;
}

const RECONCILE_MS = 5 * 60_000;

type StoredRun = typeof anvilTrainingRuns.$inferSelect;

export type RemotePlace = Exclude<RunPlace, { kind: "local" }>;

/** Null for this machine, which is how a run without a place is stored. */
export function remotePlace(
	place: RunPlace | null | undefined,
): RemotePlace | null {
	return place && place.kind !== "local" ? place : null;
}

/** The machines, other than this one, that runs can train on. */
export class AnvilPlaces {
	readonly machines: AnvilMachines;
	readonly spending: AnvilSpending;
	readonly timing: RemoteTiming;
	readonly runpod: Runpod;
	private readonly cloud: CloudProvider;
	private timer: NodeJS.Timeout | undefined;

	constructor(
		db: HostDb,
		{ ssh, timing, secrets, runpod, cloud }: PlacesDependencies = {},
	) {
		this.machines = new AnvilMachines(db, ssh);
		this.spending = new AnvilSpending(db);
		this.runpod = new Runpod(
			db,
			this.spending,
			secrets ?? systemSecrets(),
			ssh,
			runpod,
		);
		this.cloud = cloud ?? this.runpod;
		this.timing = { ...DEFAULT_REMOTE_TIMING, ...timing };
	}

	provider(id: ProviderId): CloudProvider {
		if (id !== "runpod")
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Anvil cannot train there yet.",
			);
		return this.cloud;
	}

	/**
	 * Checks the limits again when a paid run starts, and reserves the money in
	 * the same tick.
	 */
	reserve(run: StoredRun) {
		const { place, spec, usdPerHour, id } = run;
		const maxMinutes = spec.limits?.maxMinutes;
		if (place?.kind !== "provider" || usdPerHour === null || !maxMinutes)
			throw new Error("A paid run needs a price and a time limit.");
		this.spending.assertFits(usdPerHour, maxMinutes, id);
		this.spending.open({
			runId: id,
			runName: spec.name,
			projectId: run.projectId,
			provider: place.provider,
			gpuType: place.gpuType,
			startedBy: run.startedBy ?? "user",
			startedAt: Date.now(),
			usdPerHour,
			maxMinutes: paidMachineMinutes(maxMinutes),
		});
	}

	/** Trains a run on its machine, or finds it there again. */
	run(
		run: StoredRun,
		{
			cwd,
			outputRoot,
			localPython,
			maxSeconds,
			freeDiskBytes,
			hooks,
		}: {
			cwd: string;
			outputRoot: string;
			localPython: string | null;
			maxSeconds: number;
			freeDiskBytes: () => number | null;
			hooks: RemoteHooks;
		},
	): RemoteRunProcess {
		const { id } = run;
		const outputDir = join(outputRoot, id);
		const { interpreter, machine, setup, spec } = this.machineFor(
			run,
			outputDir,
		);
		return new RemoteRun({
			id,
			outputDir,
			machine,
			hooks,
			freeDiskBytes,
			timing: this.timing,
			job: (folder) =>
				buildJob(
					{
						runId: id,
						spec,
						configuration: run.configuration,
						provenance: run.provenance,
						cwd,
						outputRoot,
						interpreter,
						localPython,
						maxSeconds,
						setup,
					},
					folder,
				),
		});
	}

	private machineFor(run: StoredRun, outputDir: string) {
		const { place, id, spec } = run;
		if (place?.kind === "ssh")
			return {
				interpreter: this.machines.require(place.machineId).interpreter,
				machine: this.machines.remote(place.machineId),
				setup: [],
				spec,
			};
		if (place?.kind !== "provider")
			throw new Error("The place of this run is not known.");
		const rented = this.provider(place.provider).machine({
			runId: id,
			gpuType: place.gpuType,
			gpuCount: rentedGpus(spec),
			usdPerHour: run.usdPerHour ?? 0,
			maxMinutes: paidMachineMinutes(spec.limits?.maxMinutes ?? 0),
			remoteId: run.remoteId,
			outputDir,
			onRented: (remoteId) => this.spending.rented(id, remoteId),
		});
		const machine: RemoteMachine = {
			rented: true,
			open: (signal) => rented.open(signal),
			gone: () => rented.gone(),
			// A charge stays open until the provider confirms that it is off.
			release: async () => {
				await rented.release();
				this.spending.close(id);
			},
		};
		return {
			interpreter: "python3",
			machine,
			// The image of a rented machine has PyTorch but not these.
			setup:
				run.configuration?.recipe === "lora"
					? [
							[
								"python3",
								...["-m", "pip", "install", "--quiet"],
								...["transformers", "peft", "datasets"],
							],
						]
					: [],
			// A rented machine numbers its GPUs from zero, whatever the spec names.
			spec: { ...spec, gpuIds: [], gpuCount: rentedGpus(spec) },
		};
	}

	statuses(): Promise<ProviderStatus[]> {
		return Promise.all(
			providerIds.map(async (provider) =>
				provider === "runpod"
					? this.runpod.status()
					: { provider, supported: false, connected: false, problem: null },
			),
		);
	}

	/** Makes sure that no machine of an ended run stays on. */
	async reconcile() {
		// Without a rental in the past there is nothing to find, and no key to read.
		if (!this.spending.hasCharges()) return;
		await this.runpod
			.reconcile()
			.catch((error) =>
				console.warn(
					"[anvil-runs] could not check the rented machines:",
					(error as Error).message,
				),
			);
	}

	start() {
		void this.reconcile();
		this.timer = setInterval(() => {
			const now = Date.now();
			const bills = this.spending.unbilled(now - 24 * 3_600_000, now);
			if (this.spending.openCharges().length > 0 || bills.length > 0)
				void this.reconcile();
		}, RECONCILE_MS);
		this.timer.unref();
	}

	stop() {
		clearInterval(this.timer);
	}
}

export const rentedGpus = (spec: RunSpec) =>
	spec.gpuCount ?? (spec.gpuIds.length || 1);
