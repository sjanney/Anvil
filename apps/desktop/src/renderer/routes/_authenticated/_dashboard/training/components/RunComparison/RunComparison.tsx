import type { MetricChange } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";

interface RunComparisonProps {
	metrics: MetricChange[];
	baselineOnly: [string, number][];
	candidateOnly: [string, number][];
}

export function RunComparison({
	metrics,
	baselineOnly,
	candidateOnly,
}: RunComparisonProps) {
	const { formatNumber } = useFormat();
	const formatMetric = (value: number) =>
		formatNumber(value, { maximumSignificantDigits: 6 });
	const rows = [
		...metrics,
		...baselineOnly.map(([metric, baseline]) => ({
			metric,
			baseline,
			candidate: null,
			delta: null,
		})),
		...candidateOnly.map(([metric, candidate]) => ({
			metric,
			baseline: null,
			candidate,
			delta: null,
		})),
	];
	return (
		<>
			{metrics.length === 0 && (
				<p className="text-sm text-muted-foreground">
					<Trans>No shared metrics</Trans>
				</p>
			)}
			{rows.length > 0 && (
				<div className="overflow-x-auto">
					<table className="w-full text-left text-sm">
						<thead>
							<tr className="border-b">
								<th scope="col" className="py-2 pr-2">
									<Trans>Metrics</Trans>
								</th>
								<th scope="col" className="py-2 pr-2">
									<Trans>Baseline</Trans>
								</th>
								<th scope="col" className="py-2 pr-2">
									<Trans>Current</Trans>
								</th>
								<th scope="col" className="py-2">
									<Trans>Difference</Trans>
								</th>
							</tr>
						</thead>
						<tbody>
							{rows.map(({ metric, baseline, candidate, delta }) => (
								<tr key={metric} className="border-b last:border-0">
									<th scope="row" className="break-all py-2 pr-2 font-normal">
										{metric}
									</th>
									<td className="py-2 pr-2 tabular-nums">
										{baseline == null ? "—" : formatMetric(baseline)}
									</td>
									<td className="py-2 pr-2 tabular-nums">
										{candidate == null ? "—" : formatMetric(candidate)}
									</td>
									<td className="py-2 tabular-nums">
										{delta == null
											? "—"
											: formatNumber(delta, {
													maximumSignificantDigits: 6,
													signDisplay: "exceptZero",
												})}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</>
	);
}
