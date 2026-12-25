import type { ExperimentResults } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import {
	metricFormat,
	metricLabel,
} from "renderer/routes/_authenticated/_dashboard/training/utils/runMetrics";

const MIN_SEEDS = 2;

/** What the results prove, and what is still missing for a proof. */
export function ExperimentVerdict({
	metricKey,
	results,
	bestName,
	target,
	direction,
}: {
	metricKey: string;
	results: ExperimentResults;
	bestName: string | undefined;
	target: number | null;
	direction: "min" | "max";
}) {
	const { formatList, formatNumber } = useFormat();
	const { best, baseline, verdict, reason, difference, seedsNeeded } = results;
	const otherMetrics = results.otherMetrics ?? [];
	const number = (value: number) =>
		formatNumber(value, metricFormat(metricKey, value));
	const metric = metricLabel(metricKey);
	const name = <span>{bestName}</span>;
	const needsSeeds =
		verdict === "unproven" &&
		((best?.seeds ?? 0) < MIN_SEEDS || (baseline?.seeds ?? 0) < MIN_SEEDS);
	const range = difference && {
		low: number(Math.min(Math.abs(difference.low), Math.abs(difference.high))),
		high: number(Math.max(Math.abs(difference.low), Math.abs(difference.high))),
	};
	return (
		<section className="space-y-0.5 text-[13px]">
			<p className="font-semibold text-[15px] leading-snug">
				{!best && otherMetrics.length > 0 ? (
					<Trans>No finished run has the metric {metricKey}.</Trans>
				) : !best ? (
					<Trans>No run has finished with a result yet.</Trans>
				) : !baseline || verdict === null ? (
					<Trans>
						{name} is the best setup so far: {metric} {number(best.mean)}
					</Trans>
				) : verdict === "better" ? (
					<Trans>
						{name} is better than the baseline: {metric} {number(best.mean)}{" "}
						instead of {number(baseline.mean)}
					</Trans>
				) : needsSeeds ? (
					<Trans>
						{name} looks better than the baseline, but this is not proven.
						Repeat both with 2 or more seeds.
					</Trans>
				) : (
					<Trans>
						Too close to call: the gap between {name} and the baseline can come
						from the seed.
					</Trans>
				)}
			</p>
			{!best && otherMetrics.length > 0 && (
				<p className="text-muted-foreground">
					<Trans>The runs have: {formatList(otherMetrics)}</Trans>
				</p>
			)}
			{verdict === "better" && range && (
				<p className="text-muted-foreground">
					<Trans>
						The real gain is likely between {range.low} and {range.high}.
					</Trans>
				</p>
			)}
			{reason === "close" && (
				<p className="text-muted-foreground">
					{seedsNeeded ? (
						<Trans>
							Seeds that each setup needs to settle this: about{" "}
							{formatNumber(seedsNeeded)}
						</Trans>
					) : (
						<Trans>The gap is too small to prove with a few more seeds.</Trans>
					)}
				</p>
			)}
			{reason === "same_every_seed" && (
				<p className="text-muted-foreground">
					<Trans>
						Every seed gave the same result. Check that the script uses
						ANVIL_SEED.
					</Trans>
				</p>
			)}
			{target !== null && (
				<p className="text-muted-foreground">
					{results.targetMet ? (
						<Trans>
							The target is met with every seed: {metric} {number(target)}
						</Trans>
					) : direction === "min" ? (
						<Trans>
							Target: {metric} of {number(target)} or less
						</Trans>
					) : (
						<Trans>
							Target: {metric} of {number(target)} or more
						</Trans>
					)}
				</p>
			)}
		</section>
	);
}
