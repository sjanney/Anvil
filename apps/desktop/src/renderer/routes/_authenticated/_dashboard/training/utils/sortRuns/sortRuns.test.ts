import { expect, test } from "bun:test";
import { type RunSort, sortableMetrics, sortRuns } from "./sortRuns";

const run = (
	id: string,
	startedAt: number | null,
	finishedAt: number | null,
	metrics: Record<string, number> | null = null,
) => ({ id, startedAt, finishedAt, metrics });

const RUNS = [
	run("waits", null, null),
	run("short", 90, 100, { eval_loss: 0.4, accuracy: 0.7, epoch: 3 }),
	run("trains", 50, null, { eval_loss: Number.NaN }),
	run("long", 0, 80, { eval_loss: 0.2, accuracy: 0.6 }),
];
const order = (sort: RunSort) => sortRuns(RUNS, sort, 100).map(({ id }) => id);

test("puts the best result first, whichever direction is better", () => {
	expect(order({ by: "metric", key: "eval_loss" })).toEqual([
		"long",
		"short",
		"waits",
		"trains",
	]);
	expect(order({ by: "metric", key: "accuracy" }).slice(0, 2)).toEqual([
		"short",
		"long",
	]);
	expect(sortableMetrics(RUNS)).toEqual(["accuracy", "eval_loss"]);
});

test("puts the longest run first, and counts one that still trains", () => {
	expect(order({ by: "duration" })).toEqual([
		"long",
		"trains",
		"short",
		"waits",
	]);
});

test("puts the largest run first, and one of unknown size last", () => {
	const runs = [
		{ ...run("unknown", 0, 1) },
		{ ...run("small", 0, 1), bytes: 0 },
		{ ...run("large", 0, 1), bytes: 9 },
	];
	expect(sortRuns(runs, { by: "size" }, 1).map(({ id }) => id)).toEqual([
		"large",
		"small",
		"unknown",
	]);
});
