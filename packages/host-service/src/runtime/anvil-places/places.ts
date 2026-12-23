import type {
	ProviderId,
	ProviderStatus,
	RunPlace,
	RunSpec,
} from "@anvil/core";
import { providerIds } from "@anvil/core";
import type { HostDb } from "../../db";
import { TrainingError } from "../anvil-runs/training-error";
import { AnvilMachines } from "./machines";
import type { CloudProvider } from "./provider";
import { DEFAULT_REMOTE_TIMING, type RemoteTiming } from "./remote-run";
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
