import { expect, test } from "bun:test";
import { experimentResults, runSpecSchema } from "@anvil/core";
import { seedGroups } from "./seedGroups";

test("groups seeds by setup, best first, and tells setups with one name apart", () => {
	const spec = (args: string[], seed: number) =>
		runSpecSchema.parse({
			version: 1,
			name: "LoRA",
			command: "python3",
			args,
			seed,
		});
	const runs = [
		{ id: "a1", spec: spec(["8"], 1), value: 0.8 },
		{ id: "a2", spec: spec(["8"], 2), value: 0.7 },
		{ id: "b1", spec: spec(["16"], 1), value: 0.5 },
	].map((run) => ({
		...run,
		name: run.spec.name,
		seed: run.spec.seed ?? null,
		code: "same",
		data: null,
		status: "succeeded" as const,
		metrics: { loss: run.value },
	}));
	const results = experimentResults(runs, {
		metric: "loss",
		direction: "min",
		target: null,
	});
	expect(
		seedGroups(results, runs).map(({ name, values }) => [name, values.length]),
	).toEqual([
		["LoRA", 1],
		["LoRA (2)", 2],
	]);
});
