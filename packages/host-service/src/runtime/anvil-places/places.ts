import type { RunPlace } from "@anvil/core";
import type { HostDb } from "../../db";
import { AnvilMachines } from "./machines";
import { DEFAULT_REMOTE_TIMING, type RemoteTiming } from "./remote-run";
import type { SshSettings } from "./shell";

export interface PlacesDependencies {
	ssh?: SshSettings;
	timing?: Partial<RemoteTiming>;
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
	readonly timing: RemoteTiming;

	constructor(db: HostDb, { ssh, timing }: PlacesDependencies = {}) {
		this.machines = new AnvilMachines(db, ssh);
		this.timing = { ...DEFAULT_REMOTE_TIMING, ...timing };
	}
}
