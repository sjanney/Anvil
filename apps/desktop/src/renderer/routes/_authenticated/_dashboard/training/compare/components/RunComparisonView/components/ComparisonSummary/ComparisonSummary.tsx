import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { LuInfo, LuTriangleAlert } from "react-icons/lu";
import type { RunRecord } from "../../../../../types";
import {
	headlineMetric,
	metricFormat,
	metricLabel,
} from "../../../../../utils/runMetrics";
import { compareSetups } from "../../utils/compareSetups";

/** Says which run did best on the main result, and when the comparison is not a fair one. */
export function ComparisonSummary({ runs }: { runs: RunRecord[] }) {
	const { formatNumber } = useFormat();
	const key = runs
		.map(({ artifacts }) => headlineMetric(artifacts.metrics)?.key)
		.find((candidate) => candidate !== undefined);
	const comparison = key ? compareSetups(runs, key) : null;
	const [best] = comparison?.setups ?? [];
	const isEvaluation = runs.every(
		({ configuration }) => configuration?.recipe === "evaluation",
	);
	const number = (value: number) =>
		formatNumber(value, metricFormat(key ?? "", value));
	const datasets = new Set(
		runs.map(({ configuration }) => configuration?.dataset ?? null),
	);
	const unfinished = runs.some(({ status }) => status !== "succeeded");
	const needsSeeds =
		!isEvaluation &&
		(comparison?.verdict === "repeat" ||
			(comparison?.verdict === "close" &&
				comparison.setups.some(({ runs }) => runs === 1)));
	const metric = key ? metricLabel(key) : "";
	return (
		<section className="space-y-1.5 text-[13px]">
			<p className="font-semibold text-[15px] leading-snug">
				{!best || !comparison ? (
					<Trans>No run is clearly best on the results so far.</Trans>
				) : comparison.verdict === "single" ? (
					best.runs > 1 ? (
						<Trans>
							The same setup with different seeds: {metric} {number(best.mean)}{" "}
							on average, from {number(best.best)} to {number(best.worst)}
						</Trans>
					) : (
						<Trans>Only one of these runs has a result.</Trans>
					)
				) : comparison.verdict === "close" ? (
					<Trans>
						Too close to call.{" "}
						<span className="font-semibold">{best.name}</span> is slightly ahead
						({metric} {number(best.mean)}), but the difference can come from the
						seed.
					</Trans>
				) : best.runs > 1 ? (
					<Trans>
						<span className="font-semibold">{best.name}</span> has the best
						result: {metric} {number(best.mean)} on average
					</Trans>
				) : (
					<Trans>
						<span className="font-semibold">{best.name}</span> has the best
						result: {metric} {number(best.mean)}
					</Trans>
				)}
			</p>
			{(datasets.size > 1 || unfinished || needsSeeds) && (
				<ul className="space-y-1 text-muted-foreground">
					{needsSeeds && (
						<li className="flex items-start gap-2">
							<LuInfo aria-hidden className="mt-0.5 size-3.5 shrink-0" />
							<Trans>
								Run each setup with 2 or more seeds to be sure of the winner.
							</Trans>
						</li>
					)}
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
