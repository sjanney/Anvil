import { isPaidPlace } from "@anvil/core";
import { useState } from "react";
import { useAnvilPlaces } from "renderer/routes/_authenticated/_dashboard/hooks/useAnvilPlaces";
import { usePlaceName } from "renderer/routes/_authenticated/_dashboard/hooks/usePlaceName";
import { useTrainingCompute } from "renderer/routes/_authenticated/_dashboard/hooks/useTrainingCompute";
import {
	paidTimeLimit,
	rentedGpus,
} from "renderer/routes/_authenticated/_dashboard/utils/paidRun";
import type { RunRecord } from "../../../types";
import type { PaidRelaunchDialogProps } from "../../components/PaidRelaunchDialog";
import type { Relaunch } from "../useRelaunchRun";

/** Starts a free run at once. A paid one waits for a person to accept its cost. */
export function usePaidRelaunch(
	run: RunRecord | null | undefined,
	start: (request: Relaunch) => void,
) {
	const [asked, setAsked] = useState<{ id: string; request: Relaunch } | null>(
		null,
	);
	const pending = run && asked?.id === run.id ? asked.request : null;
	const places = useAnvilPlaces({ enabled: !!pending });
	const compute = useTrainingCompute({ enabled: !!pending });
	const placeName = usePlaceName();

	const relaunch = (request: Relaunch) => {
		if (run && isPaidPlace(run.place)) setAsked({ id: run.id, request });
		else start(request);
	};

	let dialog: PaidRelaunchDialogProps | null = null;
	const place = run?.place;
	if (run && pending && place?.kind === "provider") {
		const gpu = places.gpus[place.provider]?.find(
			({ gpuType }) => gpuType === place.gpuType,
		);
		const hostMinutes = compute.data?.limits.maxRunMinutes;
		const isLoading =
			!compute.error &&
			!places.error &&
			!places.gpuErrors[place.provider] &&
			(!hostMinutes ||
				places.support === "loading" ||
				(places.support === "ready" &&
					(!places.costs ||
						places.providers.length === 0 ||
						(places.providers.some(
							({ provider, connected }) =>
								provider === place.provider && connected,
						) &&
							!places.gpus[place.provider]))));
		dialog = {
			runName: run.spec.name,
			placeName: placeName(place, places) ?? "",
			usdPerHour:
				gpu && gpu.usdPerHour > 0
					? gpu.usdPerHour * rentedGpus(run.spec)
					: null,
			maxMinutes: hostMinutes && paidTimeLimit(run.spec, hostMinutes),
			costs: places.costs,
			isLoading,
			onStart: () => {
				setAsked(null);
				start(pending);
			},
			onClose: () => setAsked(null),
		};
	}
	return { relaunch, dialog };
}
