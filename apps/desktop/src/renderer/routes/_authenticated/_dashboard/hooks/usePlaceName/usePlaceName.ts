import type { Machine, ProviderGpu, RunPlace } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import { PROVIDER_NAMES } from "../../utils/providerNames";
import { shortGpuName } from "../../utils/shortGpuName";

/** Where a run trains, in words. Null for this machine. */
export function usePlaceName() {
	const { t } = useLingui();
	return (
		place: RunPlace | null | undefined,
		{
			machines = [],
			gpus = [],
		}: { machines?: Machine[]; gpus?: ProviderGpu[] } = {},
	): string | null => {
		if (place?.kind === "ssh")
			return (
				machines.find(({ id }) => id === place.machineId)?.name ??
				t`Another machine`
			);
		if (place?.kind !== "provider") return null;
		const gpu = gpus.find(({ gpuType }) => gpuType === place.gpuType);
		return `${PROVIDER_NAMES[place.provider]}, ${shortGpuName(gpu?.name ?? place.gpuType)}`;
	};
}
