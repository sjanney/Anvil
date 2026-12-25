import { expect, test } from "bun:test";
import { runHints } from "./runHints";

type Run = Parameters<typeof runHints>[0];

/** A run whose training loss falls all the time. */
function run(validation: number[], change: Partial<Run> = {}): Run {
	return {
		status: "succeeded",
		configuration: null,
		artifacts: { metrics: { validation_loss: validation.at(-1) ?? 0 } },
		progress: {
			samples: validation.map((validation_loss, index) => ({
				step: (index + 1) * 10,
				values: { loss: 10 - index, validation_loss },
			})),
			checkpoints: [],
		},
		...change,
	};
}

const report = (used: number, held_out: number, skipped = 0) => ({
	samples: [],
	checkpoints: [],
	dataReport: { used, held_out, skipped: { empty: skipped } },
});

test("a loss that still falls at the end asks for more steps", () => {
	expect(runHints(run([4, 3, 2.5, 2]))).toEqual([{ kind: "stillImproving" }]);
	expect(runHints(run([4, 2.01, 2.005, 2, 2]))).toEqual([]);
});

test("a loss that rises again asks for the step where it was best", () => {
	expect(runHints(run([4, 2, 2.5, 3]))).toEqual([
		{ kind: "overfitting", bestStep: 20 },
	]);
});

test("a loss that never fell is no progress, if the start is known", () => {
	expect(runHints(run([2, 2, 2.01, 2]))).toEqual([{ kind: "noProgress" }]);
	expect(runHints(run(new Array(600).fill(2)))).toEqual([]);
});

test("too few checks say nothing", () => {
	expect(runHints(run([4, 3, 2]))).toEqual([]);
});

test("a run without a score on held-out rows says so", () => {
	const samples = [{ step: 1, values: { loss: 2, learning_rate: 0.1 } }];
	const training = { progress: { samples, checkpoints: [] } };
	expect(
		runHints(run([], { ...training, artifacts: { metrics: { loss: 2 } } })),
	).toEqual([{ kind: "onlyTraining" }]);
	expect(
		runHints(run([], { ...training, artifacts: { metrics: { accuracy: 1 } } })),
	).toEqual([]);
});

test("few held-out rows and many rows left out lower the trust", () => {
	expect(runHints(run([], { progress: report(90, 10, 100) }))).toEqual([
		{ kind: "fewHeldOut", rows: 10 },
		{ kind: "manyLeftOut", share: 0.5 },
	]);
	expect(runHints(run([], { progress: report(900, 100, 10) }))).toEqual([]);
});

test("only a finished training run gets hints", () => {
	expect(runHints(run([4, 3, 2.5, 2], { status: "running" }))).toEqual([]);
	expect(
		runHints(
			run([4, 3, 2.5, 2], {
				configuration: { recipe: "evaluation" } as Run["configuration"],
			}),
		),
	).toEqual([]);
});
