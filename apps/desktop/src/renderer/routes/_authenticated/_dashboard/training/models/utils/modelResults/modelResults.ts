import type { TrainingRunRow } from "../../../types";
import { metricDirection } from "../../../utils/bestRunByMetric";
import { runArguments } from "../../../utils/runArguments";
import { runMeasurements } from "../../../utils/runMeasurements";
import { headlineMetric } from "../../../utils/runMetrics";

export interface ModelResult {
	id: string;
	name: string;
	seed: number | null;
	metric: { key: string; value: number };
	p95LatencyMs: number | null;
	tokensPerSecond: number | null;
	peakMemoryBytes: number | null;
	stepsPerMinute: number | null;
}

export const usesModel = (
	{ configuration, spec }: Pick<TrainingRunRow, "configuration" | "spec">,
	id: string,
) =>
	configuration?.model === id || runArguments(spec.args).get("--model") === id;

/** Finished runs with this model and what they measured, best first within each metric. */
export function modelResults(
	id: string,
	runs: readonly TrainingRunRow[],
): ModelResult[] {
	return runs
		.filter((run) => run.status === "succeeded" && usesModel(run, id))
		.flatMap((run) => {
			const metric = headlineMetric(run.metrics);
			if (!metric) return [];
			return [
				{
					id: run.id,
					name: run.spec.name,
					seed: run.spec.seed ?? null,
					metric,
					...runMeasurements(run.metrics),
				},
			];
		})
		.sort((a, b) =>
			a.metric.key === b.metric.key
				? metricDirection(a.metric.key) === "higher"
					? b.metric.value - a.metric.value
					: a.metric.value - b.metric.value
				: b.metric.key.localeCompare(a.metric.key),
		);
}
