import type { TrainingRunRow } from "../../types";
import { metricDirection } from "../bestRunByMetric";

export type RunSort =
	| { by: "date" }
	| { by: "duration" }
	| { by: "metric"; key: string };

type SortableRun = Pick<TrainingRunRow, "startedAt" | "finishedAt" | "metrics">;

/** The metrics that can be best or worst. Others, such as a step count, have no order that helps. */
export function sortableMetrics(runs: readonly SortableRun[]) {
	return [...new Set(runs.flatMap(({ metrics }) => Object.keys(metrics ?? {})))]
		.filter((key) => metricDirection(key) !== null)
		.sort();
}

/** Best result or longest run first. Runs without a value come last, and keep their order. */
export function sortRuns<Run extends SortableRun>(
	runs: readonly Run[],
	sort: RunSort,
	now: number,
): Run[] {
	if (sort.by === "date") return [...runs];
	const sign =
		sort.by === "metric" && metricDirection(sort.key) === "lower" ? 1 : -1;
	const rankOf = (run: Run) => {
		const value =
			sort.by === "metric"
				? run.metrics?.[sort.key]
				: run.startedAt === null
					? undefined
					: (run.finishedAt ?? now) - run.startedAt;
		return value === undefined || !Number.isFinite(value)
			? Number.POSITIVE_INFINITY
			: value * sign;
	};
	return runs.toSorted((a, b) => {
		const [first, second] = [rankOf(a), rankOf(b)];
		return first === second ? 0 : first - second;
	});
}
