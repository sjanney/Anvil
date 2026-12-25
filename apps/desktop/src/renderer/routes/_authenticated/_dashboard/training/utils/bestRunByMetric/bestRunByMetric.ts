const LOWER_IS_BETTER = /loss|perplexity|ppl|error|wer|cer|mse|mae|rmse/i;
const HIGHER_IS_BETTER =
	/acc|f1|bleu|rouge|score|reward|precision|recall|auc|win_rate|(exact|contains|number|pattern)_match/i;

export function metricDirection(key: string): "lower" | "higher" | null {
	if (LOWER_IS_BETTER.test(key)) return "lower";
	if (HIGHER_IS_BETTER.test(key)) return "higher";
	return null;
}

/** The id of the run with the best value for a metric, when the metric has a known direction and two or more runs report it. */
export function bestRunByMetric(
	key: string,
	values: { runId: string; value: number | undefined }[],
): string | null {
	const direction = metricDirection(key);
	const reported = values.filter(
		(entry): entry is { runId: string; value: number } =>
			entry.value !== undefined && Number.isFinite(entry.value),
	);
	if (!direction || reported.length < 2) return null;
	const sorted = [...reported].sort((a, b) =>
		direction === "lower" ? a.value - b.value : b.value - a.value,
	);
	const [first, second] = sorted;
	return first && second && first.value !== second.value ? first.runId : null;
}
