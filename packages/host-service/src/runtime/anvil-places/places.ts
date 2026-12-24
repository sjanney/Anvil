import { join } from "node:path";
import type {
	ProviderId,
	ProviderStatus,
	RunPlace,
	RunSpec,
} from "@anvil/core";
import { paidMachineMinutes, providerIds } from "@anvil/core";
import { eq } from "drizzle-orm";
import {
	type anvilTrainingRuns,
	type HostDb,
	projects,
	workspaces,
} from "../../db";
import type { RemoteRunProcess } from "../anvil-runs/run-process";
import { BasetenClient, type BasetenSettings } from "./baseten";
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
import { type CloudSettings, RentedCloud } from "./rented-cloud";
import { assertDataSaved, dataProblem } from "./run-data";
import { RunpodClient } from "./runpod";
import { type SecretStore, systemSecrets } from "./secrets";
import type { SshSettings } from "./shell";
import { AnvilSpending } from "./spending";

export interface PlacesDependencies {
	ssh?: SshSettings;
	timing?: Partial<RemoteTiming>;
	secrets?: SecretStore;
	runpod?: CloudSettings;
	baseten?: BasetenSettings;
	/** Stands in for every provider. */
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
	readonly clouds: Record<ProviderId, RentedCloud>;
	private readonly cloud: CloudProvider | undefined;
	private timer: NodeJS.Timeout | undefined;

	constructor(
		private readonly db: HostDb,
		{ ssh, timing, secrets, runpod, baseten, cloud }: PlacesDependencies = {},
	) {
		this.machines = new AnvilMachines(db, ssh);
		this.spending = new AnvilSpending(db);
		const store = secrets ?? systemSecrets();
		this.clouds = {
			runpod: new RentedCloud(
				"runpod",
				"Runpod",
				db,
				this.spending,
				store,
				(key) => new RunpodClient(key, ssh, runpod),
				runpod,
			),
			baseten: new RentedCloud(
				"baseten",
				"Baseten",
				db,
				this.spending,
				store,
				(key) => new BasetenClient(key, ssh, baseten),
				baseten,
			),
		};
		this.cloud = cloud;
		this.timing = { ...DEFAULT_REMOTE_TIMING, ...timing };
	}

	provider(id: ProviderId): CloudProvider {
		return this.cloud ?? this.clouds[id];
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

	/** Why a data path cannot go with a run to another machine, or null. */
	dataProblem(
		place: RemotePlace,
		{ projectId, workspaceId }: { projectId: string; workspaceId?: string },
		path: string,
	) {
		const cwd = workspaceId
			? this.db
					.select({ path: workspaces.worktreePath })
					.from(workspaces)
					.where(eq(workspaces.id, workspaceId))
					.get()?.path
			: this.db
					.select({ path: projects.repoPath })
					.from(projects)
					.where(eq(projects.id, projectId))
					.get()?.path;
		return cwd ? dataProblem(path, cwd, place) : "missing";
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
		// The copy happens after the rental, so look at the data before it.
		let isChecked = run.remoteId !== null;
		return new RemoteRun({
			id,
			outputDir,
			machine: {
				...machine,
				open: async (signal) => {
					if (!isChecked) await assertDataSaved(run, cwd, outputRoot);
					isChecked = true;
					return machine.open(signal);
				},
			},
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
						parentRunId: run.parentRunId,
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
			onQueued: () => this.spending.wait(id),
			onQueueLeft: (at) => this.spending.restart(id, at),
			onUnused: () => this.spending.closeUnused(id),
		});
		const machine: RemoteMachine = {
			rented: true,
			open: (signal) => rented.open(signal),
			gone: () => rented.gone(),
			// A charge stays open until the provider confirms that it is off.
			release: async (succeeded) => {
				const note = await rented.release(succeeded);
				this.spending.close(id);
				return note;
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
		return Promise.all(providerIds.map((id) => this.clouds[id].status()));
	}

	/** Makes sure that no machine of an ended run stays on. */
	async reconcile() {
		await Promise.all(
			providerIds.map((id) =>
				this.clouds[id]
					.reconcile()
					.catch((error) =>
						console.warn(
							`[anvil-runs] could not check the machines of ${id}:`,
							(error as Error).message,
						),
					),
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
