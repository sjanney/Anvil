import { expect, test } from "bun:test";
import { type ExperimentRun, experimentResults } from "./experiment";
import { runSpecSchema } from "./run-spec";

let next = 0;
function run(
	setup: string,
	seed: number | undefined,
	loss: number,
	overrides: Partial<ExperimentRun> = {},
): ExperimentRun {
	return {
		id: String(next++),
		spec: runSpecSchema.parse({
			version: 1,
			name: `${setup} ${seed}`,
			command: "python3",
			args: [setup],
			seed,
		}),
		code: "tree",
		status: "succeeded",
		metrics: { loss },
		...overrides,
	};
}
const goal = { metric: "loss", direction: "min" as const, target: 0.8 };

test("one lucky run is not proof of an improvement", () => {
	const results = experimentResults([run("a", 1, 1), run("b", 1, 0.5)], goal);
	expect(results.best?.mean).toBe(0.5);
	expect(results.verdict).toBe("unproven");
});

test("repeated seeds with no overlap prove an improvement", () => {
	const base = [run("a", 1, 1), run("a", 2, 1.1)];
	expect(
		experimentResults([...base, run("b", 1, 0.7), run("b", 2, 0.79)], goal),
	).toMatchObject({ verdict: "better", targetMet: true });
	expect(
		experimentResults([...base, run("b", 1, 0.7), run("b", 2, 1.05)], goal),
	).toMatchObject({ verdict: "unproven", targetMet: false });
});

test("the same seed twice and changed code do not count as repeats", () => {
	expect(
		experimentResults([run("a", 1, 1), run("a", 1, 1)], goal).best?.seeds,
	).toBe(1);
	expect(
		experimentResults([run("a", 1, 1), run("a", 2, 1, { code: "other" })], goal)
			.candidates,
	).toHaveLength(2);
});

test("a higher metric wins for max, and failed runs are ignored", () => {
	const results = experimentResults(
		[run("a", 1, 0.5), run("b", 1, 0.9), run("c", 1, 1, { status: "failed" })],
		{ ...goal, direction: "max" },
	);
	expect(results.best?.mean).toBe(0.9);
	expect(results.targetMet).toBe(true);
});
