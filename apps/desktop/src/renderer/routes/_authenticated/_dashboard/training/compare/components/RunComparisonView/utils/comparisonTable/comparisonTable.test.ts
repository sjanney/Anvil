import { expect, test } from "bun:test";
import { guidedRunSchema, guidedRunSpec } from "@anvil/core";
import type { RunRecord } from "../../../../../types";
import { comparisonTable } from "./comparisonTable";

const run = (
	args: string[],
	metrics: Record<string, number> | null,
	seed?: number,
) =>
	({
		spec: { name: "Run", command: "python3", args, seed },
		status: metrics ? "succeeded" : "failed",
		configuration: null,
		artifacts: { metrics, checkpoints: [] },
	}) as unknown as RunRecord;

test("one row for each run, with exact values and gaps for what is missing", () => {
	expect(
		comparisonTable(
			[
				run(
					["-c", "print()", "--rank", "16", "--seed", "7", "--fast"],
					{ eval_loss: 1.18425 },
					1,
				),
				run(["train.py", "--rank=32"], null),
			],
			["A", "B"],
		),
	).toEqual([
		["run", "status", "seed", "rank", "seed (argument)", "fast", "eval_loss"],
		["A", "succeeded", "1", "16", "7", "true", "1.18425"],
		["B", "failed", "", "32", "", "", ""],
	]);
});

test("a built-in fine-tune names its model once", () => {
	const spec = guidedRunSpec(
		guidedRunSchema.parse({
			recipe: "lora",
			name: "Run",
			model: "org/model",
			dataset: "org/data",
		}),
	);
	const [head, row] = comparisonTable(
		[
			{
				...run([], { eval_loss: 1 }),
				spec,
				configuration: { model: "org/model", dataset: "org/data" },
			} as unknown as RunRecord,
		],
		["A"],
	);
	expect(head?.filter((name) => /model|dataset|seed/.test(name))).toEqual([
		"model",
		"dataset",
		"seed",
	]);
	expect(head).toContain("learning-rate");
	expect(row).toContain("org/model");
});
