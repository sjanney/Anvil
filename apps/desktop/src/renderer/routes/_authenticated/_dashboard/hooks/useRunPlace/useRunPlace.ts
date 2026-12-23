import type { RunPlace } from "@anvil/core";
import { isLocalRun } from "../../utils/runPlace";
import { useAnvilPlaces } from "../useAnvilPlaces";
import { usePlaceName } from "../usePlaceName";

/** Names the places of runs. It asks the host only when a run trains elsewhere. */
export function useRunPlace(
	runs: readonly { place?: RunPlace | null }[],
	{ live = false }: { live?: boolean } = {},
) {
	const places = useAnvilPlaces({
		enabled: runs.some((run) => !isLocalRun(run)),
		live,
	});
	const placeName = usePlaceName();
	return {
		placeNameOf: ({ place }: { place?: RunPlace | null }) =>
			placeName(place, places),
		charges: places.costs?.charges ?? [],
	};
}
