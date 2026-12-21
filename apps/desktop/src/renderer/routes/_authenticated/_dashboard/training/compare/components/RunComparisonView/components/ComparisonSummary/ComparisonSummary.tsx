import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { LuTriangleAlert } from "react-icons/lu";
import type { RunRecord } from "../../../../../types";
import { bestRunByMetric } from "../../../../../utils/bestRunByMetric";
import { headlineMetric, metricLabel } from "../../../../../utils/runMetrics";

/** Says which run did best on the main result, and when the comparison is not a fair one. */
export function ComparisonSummary({ runs }: { runs: RunRecord[] }) {
	const { formatNumber } = useFormat();
	const key = runs
		.map(({ artifacts }) => headlineMetric(artifacts.metrics)?.key)
		.find((candidate) => candidate !== undefined);
	const values = key
		? runs.map(({ id, artifacts }) => ({
				runId: id,
				value: artifacts.metrics?.[key],
			}))
		: [];
	const bestId = key ? bestRunByMetric(key, values) : null;
	const best = runs.find(({ id }) => id === bestId);
	const bestValue = key ? best?.artifacts.metrics?.[key] : undefined;
	const datasets = new Set(
		runs.map(({ configuration }) => configuration?.dataset ?? null),
	);
	const unfinished = runs.some(({ status }) => status !== "succeeded");
	const metric = key ? metricLabel(key) : "";
	return (
		<section className="space-y-2 rounded-xl border border-border bg-card px-4 py-3.5 text-sm">
			<p>
				{best && bestValue !== undefined ? (
					<Trans>
						<span className="font-medium">{best.spec.name}</span> has the best
						result: {metric}{" "}
						{formatNumber(bestValue, { maximumSignificantDigits: 4 })}
					</Trans>
				) : (
					<Trans>No run is clearly best on the results so far.</Trans>
				)}
			</p>
			{(datasets.size > 1 || unfinished) && (
				<ul className="space-y-1 text-muted-foreground">
					{datasets.size > 1 && (
						<li className="flex items-start gap-2">
							<LuTriangleAlert
								aria-hidden
								className="mt-0.5 size-3.5 shrink-0 text-warning"
							/>
							<Trans>
								These runs used different data, so their results may not compare
								fairly.
							</Trans>
						</li>
					)}
					{unfinished && (
						<li className="flex items-start gap-2">
							<LuTriangleAlert
								aria-hidden
								className="mt-0.5 size-3.5 shrink-0 text-warning"
							/>
							<Trans>Not all of these runs finished.</Trans>
						</li>
					)}
				</ul>
			)}
		</section>
	);
}
