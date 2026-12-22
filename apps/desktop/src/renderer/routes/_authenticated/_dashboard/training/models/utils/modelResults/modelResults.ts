import type { TrainingRunRow } from "../../../types";
import { metricDirection } from "../../../utils/bestRunByMetric";
import { runArguments } from "../../../utils/runArguments";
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

const P95_LATENCY = /^(?=.*p95)(?=.*latency).*_ms$/i;
const TOKENS_PER_SECOND = /^(output_)?tokens_per_sec(ond)?$/i;
const STEPS_PER_MINUTE = /^steps_per_minute$/i;
const PEAK_MEMORY = /^peak.*(?:mem|vram).*_([gm]i?b)$/i;
const BYTES: Record<string, number> = {
	gb: 1e9,
	gib: 1024 ** 3,
	mb: 1e6,
	mib: 1024 ** 2,
};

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
			const entries = Object.entries(run.metrics ?? {});
			const value = (pattern: RegExp) =>
				entries.find(([key]) => pattern.test(key))?.[1] ?? null;
			const peak = entries
				.map(([key, amount]) => {
					const unit = PEAK_MEMORY.exec(key)?.[1]?.toLowerCase();
					return unit ? amount * (BYTES[unit] ?? 1) : null;
				})
				.find((bytes) => bytes !== null);
			return [
				{
					id: run.id,
					name: run.spec.name,
					seed: run.spec.seed ?? null,
					metric,
					p95LatencyMs: value(P95_LATENCY),
					tokensPerSecond: value(TOKENS_PER_SECOND),
					peakMemoryBytes: peak ?? null,
					stepsPerMinute: value(STEPS_PER_MINUTE),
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
