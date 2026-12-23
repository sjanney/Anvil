import type { ProviderId, RunPlace } from "@anvil/core";

/** A place without the GPU that a provider rents for one run. */
export type PlaceTarget =
	| { kind: "local" }
	| { kind: "ssh"; machineId: string }
	| { kind: "provider"; provider: ProviderId };

/** One key for each place that runs can share. Also the name of its page in the URL. */
export function placeKey(place: RunPlace | PlaceTarget | null | undefined) {
	if (place?.kind === "ssh") return `machine-${place.machineId}`;
	if (place?.kind === "provider") return `provider-${place.provider}`;
	return "local";
}

export const isLocalRun = ({ place }: { place?: RunPlace | null }) =>
	placeKey(place) === "local";

/** A run that still trains, or may, on a machine that does not answer. */
export const isContactLost = ({
	contactLostAt,
	finishedAt,
}: {
	contactLostAt?: number | null;
	finishedAt: number | null;
}) => !!contactLostAt && finishedAt === null;
