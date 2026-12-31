import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Link } from "@tanstack/react-router";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import {
	type MeasuredColumn,
	MeasuredTable,
} from "../../../../../components/MeasuredTable";
import { PaneSection } from "../../../../../components/PaneSection";
import { distinctNames } from "../../../../../utils/distinctNames";
import { metricFormat, metricLabel } from "../../../../../utils/runMetrics";
import type { ModelResult } from "../../../../utils/modelResults";

const DECIMALS = { maximumFractionDigits: 1 };

/** Your finished runs with this model. A column shows only when a run measured it. */
export function ModelResults({ results }: { results: ModelResult[] }) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const formatBytes = useFormatBytes();
	const names = distinctNames(results.map(({ name }) => name));
	const columns: MeasuredColumn<ModelResult>[] = [
		{
			key: "result",
			label: <Trans>Result</Trans>,
			read: ({ metric }) => (
				<>
					<span className="mr-2 text-muted-foreground text-xs">
						{metricLabel(metric.key)}
					</span>
					{formatNumber(metric.value, metricFormat(metric.key, metric.value))}
				</>
			),
		},
		{
			key: "latency",
			label: <Trans>p95 latency</Trans>,
			read: ({ p95LatencyMs: value }) =>
				value === null
					? null
					: formatNumber(value, {
							...DECIMALS,
							style: "unit",
							unit: "millisecond",
						}),
		},
		{
			key: "speed",
			label: <Trans>Tokens/s</Trans>,
			read: ({ tokensPerSecond: value }) =>
				value === null ? null : formatNumber(value, DECIMALS),
		},
		{
			key: "memory",
			label: <Trans>Peak memory</Trans>,
			read: ({ peakMemoryBytes: value }) =>
				value === null ? null : formatBytes(value),
		},
		{
			key: "steps",
			label: <Trans>Steps/min</Trans>,
			read: ({ stepsPerMinute: value }) =>
				value === null ? null : formatNumber(value, DECIMALS),
		},
	];

	return (
		<PaneSection title={<Trans>Your results with this model</Trans>}>
			<MeasuredTable
				rows={results}
				columns={columns}
				nameLabel={<Trans context="a training run">Run</Trans>}
				nameClassName="w-2/5 max-w-0 truncate"
				keyOf={({ id }) => id}
				renderName={(result, index) => (
					<>
						<Link
							to="/training/$runId"
							params={{ runId: result.id }}
							title={result.name}
							className="hover:underline"
						>
							{names[index]}
						</Link>
						{result.seed !== null && (
							<span className="ml-1.5 text-muted-foreground tabular-nums">
								{t`seed ${formatNumber(result.seed)}`}
							</span>
						)}
					</>
				)}
			/>
		</PaneSection>
	);
}
