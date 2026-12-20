import {
	metricChange,
	type RunMetrics,
	type RunSpec,
	type RunStatus,
} from "@anvil/core";
import type { anvilRunEvents } from "../../db";

export type EventInsert = typeof anvilRunEvents.$inferInsert;

export function trainingEvents(
	run: { id: string; spec: RunSpec; baselineMetric: number | null },
	status: RunStatus,
	createdAt: number,
	metrics: RunMetrics | null,
): EventInsert[] {
	const event = { runId: run.id, createdAt };
	if (status === "failed" || status === "interrupted") {
		return [{ ...event, kind: "run.failed" }];
	}
	if (status !== "succeeded") return [];
	const events: EventInsert[] = [{ ...event, kind: "run.completed" }];
	const { regression } = run.spec;
	if (
		!regression ||
		run.baselineMetric === null ||
		!metrics ||
		!Object.hasOwn(metrics, regression.metric)
	)
		return events;
	const change = metricChange(
		regression.metric,
		run.baselineMetric,
		metrics[regression.metric] as number,
	);
	if (change.delta === null) return events;
	const worsening =
		regression.direction === "lower" ? change.delta : -change.delta;
	if (worsening > regression.tolerance) {
		events.push({
			...event,
			kind: "eval.regressed",
			regression: { ...change, baselineRunId: regression.baselineRunId },
		});
	}
	return events;
}
