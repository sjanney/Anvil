import type { ProviderId, RunPlace, RunSpec } from "@anvil/core";
import type { HostDb } from "../../db";
import { TrainingError } from "../anvil-runs/training-error";
import { AnvilMachines } from "./machines";
import type { CloudProvider } from "./provider";
import { DEFAULT_REMOTE_TIMING, type RemoteTiming } from "./remote-run";
import type { SshSettings } from "./shell";
import { AnvilSpending } from "./spending";

export interface PlacesDependencies {
	ssh?: SshSettings;
	timing?: Partial<RemoteTiming>;
	runpod?: CloudProvider;
}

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
	private readonly runpod: CloudProvider | undefined;

	constructor(db: HostDb, { ssh, timing, runpod }: PlacesDependencies = {}) {
		this.machines = new AnvilMachines(db, ssh);
		this.spending = new AnvilSpending(db);
		this.runpod = runpod;
		this.timing = { ...DEFAULT_REMOTE_TIMING, ...timing };
	}

	provider(id: ProviderId): CloudProvider {
		if (id !== "runpod" || !this.runpod)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Anvil cannot train there yet.",
			);
		return this.runpod;
	}
}

export const rentedGpus = (spec: RunSpec) =>
	spec.gpuCount ?? (spec.gpuIds.length || 1);
