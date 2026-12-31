import { expect, test } from "bun:test";
import { guidedRunSchema, guidedRunSpec, type RunSpec } from "@anvil/core";
import { changeRunDrafts } from "./changeRunDrafts";

const record = (spec: RunSpec) => ({ spec, projectId: "p1", place: null });
const script = guidedRunSpec(
	guidedRunSchema.parse({
		recipe: "project-script",
		name: "My script",
		command: "python3",
		args: ["train.py", "--lr=0.1"],
		gpuIds: [1],
	}),
);

test("a fine-tune opens in its form with every setting and its seed", () => {
	const settings = {
		model: "org/model",
		dataset: "rows.jsonl",
		steps: 440,
		examples: 900,
		rank: 8,
		learningRate: 0.00005,
		seed: 7,
	};
	const spec = guidedRunSpec(
		guidedRunSchema.parse({ recipe: "lora", name: "Rank 8", ...settings }),
	);
	expect(
		changeRunDrafts({
			...record({ ...spec, limits: { ...spec.limits, maxMinutes: 90 } }),
			place: { kind: "ssh", machineId: "m1" },
			configuration: { recipe: "lora" },
		}),
	).toMatchObject({
		recipe: "lora",
		name: "Rank 8",
		place: "m1",
		minutes: 90,
		forms: { lora: settings },
	});
});

test("a script opens in its form", () => {
	expect(
		changeRunDrafts({
			...record(script),
			configuration: { recipe: "project-script", model: "org/model" },
		}),
	).toMatchObject({
		recipe: "project-script",
		forms: {
			"project-script": {
				command: "python3",
				args: "train.py\n--lr=0.1",
				model: "org/model",
				device: "1",
			},
		},
	});
});

test("a setting without a field opens the run spec, and starts from the beginning", () => {
	const drafts = changeRunDrafts({
		...record({
			...script,
			seed: 3,
			resume: {
				runId: "00000000-0000-4000-a000-000000000001",
				checkpoint: "step-2",
			},
		}),
		configuration: { recipe: "project-script" },
	});
	expect(drafts.advanced).toBe(true);
	expect(JSON.parse(String(drafts.spec))).toEqual({ ...script, seed: 3 });
});
