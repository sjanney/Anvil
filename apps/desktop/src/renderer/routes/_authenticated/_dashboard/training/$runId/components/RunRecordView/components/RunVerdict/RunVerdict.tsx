import { isActiveRun } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { PaneSummary } from "../../../../../components/PaneSummary";
import { TermHint } from "../../../../../components/TermHint";
import type { RunRecord } from "../../../../../types";
import { metricDirection } from "../../../../../utils/bestRunByMetric";
import { isCloseResult } from "../../../../../utils/isCloseResult";
import {
	defaultMetric,
	headlineMetric,
	metricFormat,
	metricLabel,
} from "../../../../../utils/runMetrics";

/** What the run shows so far, in one sentence, and how far to trust it. */
export function RunVerdict({
	run,
	previousBest,
	isRepeated,
}: {
	run: RunRecord;
	/** The best earlier value of the headline metric. */
	previousBest: number | null;
	/** Another seed of the same setup has finished. */
	isRepeated: boolean;
}) {
	const { formatNumber } = useFormat();
	const headline = headlineMetric(run.artifacts.metrics);
	const number = (key: string, value: number) =>
		formatNumber(value, metricFormat(key, value));

	if (isActiveRun(run.status)) {
		const samples = run.progress?.samples ?? [];
		const key = defaultMetric(
			samples.flatMap(({ values }) => Object.keys(values)),
		);
		const reported = samples.filter(
			({ values }) => key !== undefined && values[key] !== undefined,
		);
		const first = reported[0];
		const last = reported.at(-1);
		if (!key || !first || !last)
			return (
				<PaneSummary title={<Trans>Waiting for the first metrics</Trans>} />
			);
		const metric = metricLabel(key);
		const from = number(key, first.values[key] ?? 0);
		const to = number(key, last.values[key] ?? 0);
		return (
			<PaneSummary
				title={
					<Trans>
						{metric} is {to} at step {formatNumber(last.step)}
					</Trans>
				}
			>
				<Trans>
					It was {from} at step {formatNumber(first.step)}.
				</Trans>
			</PaneSummary>
		);
	}

	if (run.status !== "succeeded" || !headline) return null;
	const metric = metricLabel(headline.key);
	const value = number(headline.key, headline.value);
	const direction = metricDirection(headline.key);
	if (previousBest === null || !direction)
		return (
			<PaneSummary
				title={
					<Trans>
						{metric}: {value}
					</Trans>
				}
			>
				{direction && (
					<Trans>
						This is the first result with this script, model and data.
					</Trans>
				)}
			</PaneSummary>
		);
	const before = number(headline.key, previousBest);
	const gain =
		direction === "lower"
			? previousBest - headline.value
			: headline.value - previousBest;
	const comparison = (
		<Trans>
			{metric} is {value}, and the best before was {before}.
		</Trans>
	);
	if (
		gain !== 0 &&
		isCloseResult(
			gain > 0 ? headline.value : previousBest,
			gain > 0 ? previousBest : headline.value,
		)
	)
		return (
			<PaneSummary
				title={<Trans>About the same as the best earlier run</Trans>}
			>
				{comparison} <Trans>A gap this small can be luck.</Trans>
			</PaneSummary>
		);
	if (gain > 0)
		return (
			<PaneSummary
				title={
					isRepeated ? (
						<Trans>Better than every earlier run</Trans>
					) : (
						<Trans>Better than every earlier run, but not proven yet</Trans>
					)
				}
			>
				{comparison}{" "}
				{!isRepeated && (
					<>
						<Trans>
							With one seed, this gap can be luck. Run another seed.
						</Trans>{" "}
						<TermHint term="seed" />
					</>
				)}
			</PaneSummary>
		);
	return (
		<PaneSummary
			title={
				gain === 0 ? (
					<Trans>Same as the best earlier run</Trans>
				) : (
					<Trans>Not better than the best earlier run</Trans>
				)
			}
		>
			{comparison}
		</PaneSummary>
	);
}
