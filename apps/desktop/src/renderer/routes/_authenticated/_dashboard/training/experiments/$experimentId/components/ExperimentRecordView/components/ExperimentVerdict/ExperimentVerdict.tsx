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
	results: { best, baseline, verdict, targetMet },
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
	const { formatNumber } = useFormat();
	const number = (value: number) =>
		formatNumber(value, metricFormat(metricKey, value));
	const metric = metricLabel(metricKey);
	const name = <span className="font-medium">{bestName}</span>;
	const needsSeeds =
		verdict === "unproven" &&
		((best?.seeds ?? 0) < MIN_SEEDS || (baseline?.seeds ?? 0) < MIN_SEEDS);
	return (
		<section className="space-y-1 rounded-xl border border-border bg-card px-4 py-3.5 text-sm">
			<p>
				{!best || !baseline ? (
					<Trans>No run has finished with a result yet.</Trans>
				) : verdict === null ? (
					<Trans>
						{name} is the best setup so far: {metric} {number(best.mean)}
					</Trans>
				) : verdict === "better" ? (
					<Trans>
						{name} is better than the baseline with every seed: {metric}{" "}
						{number(best.mean)} instead of {number(baseline.mean)}
					</Trans>
				) : needsSeeds ? (
					<Trans>
						{name} looks better than the baseline, but this is not proven.
						Repeat both with 2 or more seeds.
					</Trans>
				) : (
					<Trans>
						Too close to call: the results of {name} and the baseline overlap
						between seeds.
					</Trans>
				)}
			</p>
			{target !== null && (
				<p className="text-muted-foreground">
					{targetMet ? (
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
