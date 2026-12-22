import type { RunSpec } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { PLATFORM } from "renderer/hotkeys";

/** The GPUs that a run got, or the ones it asks for until it starts. */
export function useGpuLabel() {
	const { t } = useLingui();
	const { formatList, formatNumber } = useFormat();
	return ({
		spec,
		assignedGpuIds,
	}: {
		spec: RunSpec;
		assignedGpuIds?: number[] | null;
	}) => {
		const ids = assignedGpuIds?.length ? assignedGpuIds : spec.gpuIds;
		if (ids.length > 0)
			return t({
				message: `GPU ${formatList(ids.map(String))}`,
				context: "which GPUs a training run uses",
			});
		if (spec.gpuCount)
			return t({
				message: `GPU × ${formatNumber(spec.gpuCount)}`,
				context: "how many GPUs a training run uses",
			});
		// A script on a Mac can use the processor or the Apple GPU. Anvil cannot tell which.
		return PLATFORM === "mac" ? t`This Mac` : t`CPU`;
	};
}
