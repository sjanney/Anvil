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
		data: null,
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

test("repeated seeds with a clear gap prove an improvement", () => {
	const base = [run("a", 1, 1), run("a", 2, 1.1)];
	expect(
		experimentResults([...base, run("b", 1, 0.5), run("b", 2, 0.55)], goal),
	).toMatchObject({ verdict: "better", reason: null, targetMet: true });
	expect(
		experimentResults([...base, run("b", 1, 0.7), run("b", 2, 1.05)], goal),
	).toMatchObject({ verdict: "unproven", reason: "close", targetMet: false });
});

test("repeating one seed does not make a result more certain", () => {
	const results = experimentResults(
		[run("a", 1, 1), run("a", 1, 1), run("b", 1, 0.5), run("b", 1, 0.5)],
		goal,
	);
	expect(results).toMatchObject({ verdict: "unproven", reason: "seeds" });
});

test("a metric that no run writes shows the names that exist", () => {
	const wrong = { ...goal, metric: "val_loss" };
	expect(experimentResults([run("a", 1, 1)], wrong)).toMatchObject({
		best: null,
		otherMetrics: ["loss"],
	});
	expect(experimentResults([run("a", 1, 1)], goal).otherMetrics).toBeNull();
	expect(
		experimentResults([run("a", 1, 1, { status: "running" })], wrong)
			.otherMetrics,
	).toBeNull();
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

test("runs are repeats only on data that is known to be the same", () => {
	const onData = (seed: number, hash: string | null) => {
		const base = run("a", seed, 1);
		return {
			...base,
			spec: { ...base.spec, data: ["train.jsonl"] },
			data: [{ path: "train.jsonl", kind: "content" as const, hash, bytes: 1 }],
		};
	};
	const setups = (...runs: ExperimentRun[]) =>
		experimentResults(runs, goal).candidates.length;
	expect(setups(onData(1, "x"), onData(2, "x"))).toBe(1);
	expect(setups(onData(1, "x"), onData(2, "y"))).toBe(2);
	expect(setups(onData(1, null), onData(2, null))).toBe(2);
});

test("the chosen baseline is used, and nothing replaces it before it finishes", () => {
	const runs = [run("fast", 1, 0.5), run("base", 1, 1)];
	const chosen = { ...goal, baselineRunId: runs[1]?.id };
	expect(experimentResults(runs, chosen)).toMatchObject({
		baseline: { mean: 1 },
		verdict: "unproven",
	});
	const waiting = runs.map((entry, index) =>
		index === 1 ? { ...entry, status: "running" as const } : entry,
	);
	expect(experimentResults(waiting, chosen)).toMatchObject({
		best: { mean: 0.5 },
		baseline: null,
		verdict: null,
	});
	expect(
		experimentResults([...waiting, run("base", 2, 1.1)], chosen).baseline?.mean,
	).toBe(1.1);
});
