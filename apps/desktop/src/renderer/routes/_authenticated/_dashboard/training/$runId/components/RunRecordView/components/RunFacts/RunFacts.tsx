import { Trans } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { useGpuLabel } from "renderer/routes/_authenticated/_dashboard/hooks/useGpuLabel";
import type { RunCost } from "../../../../../../utils/runCost";
import { PaneFacts } from "../../../../../components/PaneFacts";
import type { RunRecord } from "../../../../../types";
import { metricChange } from "../../../../../utils/metricChange";
import {
	headlineMetric,
	latestSample,
	metricFormat,
	metricLabel,
} from "../../../../../utils/runMetrics";

/** The main result of the run, and what it took. */
export function RunFacts({
	run,
	previousBests,
	placeName,
	cost,
	now,
}: {
	run: RunRecord;
	previousBests: Readonly<Record<string, number | null>>;
	placeName: string | null;
	cost: RunCost | null;
	now: number;
}) {
	const { formatCurrency, formatNumber } = useFormat();
	const gpuLabel = useGpuLabel();
	const result =
		headlineMetric(run.artifacts.metrics) ??
		latestSample(run.progress?.samples ?? []);
	const before =
		result && run.status === "succeeded"
			? (previousBests[result.key] ?? null)
			: null;
	const change =
		result && before !== null
			? metricChange(result.key, result.value, before)
			: null;
	return (
		<PaneFacts
			facts={[
				{
					key: "result",
					isMain: true,
					label: result && metricLabel(result.key),
					value:
						result &&
						formatNumber(result.value, metricFormat(result.key, result.value)),
					note: change?.change
						? formatNumber(change.change, change.format)
						: null,
					isGood: change?.isBetter,
				},
				{
					key: "duration",
					label: <Trans>Duration</Trans>,
					value:
						run.startedAt &&
						formatElapsed(run.startedAt, run.finishedAt ?? now),
				},
				{
					key: "compute",
					label: <Trans>Compute</Trans>,
					value: placeName ?? gpuLabel(run),
				},
				{
					key: "cost",
					label: <Trans>Cost</Trans>,
					value: cost && formatCurrency(cost.usd),
					note: cost?.isEstimate && <Trans>estimate</Trans>,
				},
			]}
		/>
	);
}
