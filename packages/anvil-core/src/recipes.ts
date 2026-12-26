import { z } from "zod";
import { loraRecipe } from "./lora-recipe";
import { type RunSpec, runSpecSchema, SMALL_RUN_DISK_GIB } from "./run-spec";
import { isTinyTextModelSpec } from "./tiny-text-model";

export const DEFAULT_MAX_LENGTH = 512;

export const loraRunSchema = z.object({
	recipe: z.literal("lora"),
	name: runSpecSchema.shape.name,
	model: z.string().trim().min(1).max(512),
	dataset: z.string().trim().min(1).max(512),
	steps: z.number().int().min(1).max(100_000).default(200),
	examples: z.number().int().min(4).max(1_000_000).default(1000),
	rank: z.number().int().min(1).max(256).default(16),
	learningRate: z.number().positive().max(1).default(0.0002),
	batchSize: z.number().int().min(1).max(1024).default(4),
	/** Batches whose gradients make one step, for a larger batch in the same memory. */
	accumulate: z.number().int().min(1).max(1024).default(1),
	/** Tokens of one row that count. The rest is cut. */
	maxLength: z.number().int().min(16).max(131_072).default(DEFAULT_MAX_LENGTH),
	seed: runSpecSchema.shape.seed,
	gpuCount: z.literal(1).optional(),
});

export const guidedRunSchema = z.discriminatedUnion("recipe", [
	z.object({
		recipe: z.literal("linear-regression"),
		name: runSpecSchema.shape.name,
	}),
	loraRunSchema,
	z.object({
		recipe: z.literal("project-script"),
		name: runSpecSchema.shape.name,
		command: runSpecSchema.shape.command,
		args: runSpecSchema.shape.args,
		gpuIds: runSpecSchema.shape.gpuIds,
		model: z.string().trim().max(512).optional(),
		dataset: z.string().trim().max(512).optional(),
	}),
]);

export type GuidedRun = z.output<typeof guidedRunSchema>;

const linearRegression = `
import json
import os
from pathlib import Path

output = Path(os.environ["ANVIL_RUN_DIR"])
training = [x / 10 for x in range(-10, 11, 2)]
validation = [x / 10 for x in range(-9, 10, 2)]
weight = bias = 0.0

with (output / "metrics.jsonl").open("w") as history:
    for step in range(1, 41):
        errors = [weight * x + bias - (2 * x + 1) for x in training]
        weight -= 0.4 * sum(x * e for x, e in zip(training, errors)) / len(training)
        bias -= 0.4 * sum(errors) / len(training)
        loss = sum(e * e for e in errors) / len(errors)
        history.write(json.dumps({"step": step, "loss": loss}) + "\\n")
        history.flush()
        if step % 10 == 0:
            print(f"step {step}: loss={loss:.8f}")

checkpoints = output / "checkpoints"
checkpoints.mkdir(exist_ok=True)
(checkpoints / "linear.json").write_text(json.dumps({"weight": weight, "bias": bias}))
loss = sum((weight * x + bias - (2 * x + 1)) ** 2 for x in validation)
(output / "metrics.json").write_text(json.dumps({"validation_loss": loss / len(validation)}))
`.trim();

export const LORA_DISK_GIB = 2;

/** A path in the project. Anything else names a dataset on Hugging Face. */
export function isDatasetFile(dataset: string) {
	return /\.(jsonl?|csv|parquet)$/i.test(dataset);
}

const shortName = (id: string) =>
	id
		.trim()
		.split("/")
		.at(-1)
		?.replace(/\.(jsonl?|csv|parquet)$/i, "") ?? "";

export function suggestRunName(model: string, dataset: string) {
	return [shortName(model), shortName(dataset)].filter(Boolean).join(" · ");
}

export function guidedRunSpec(
	input: GuidedRun,
	interpreter = "python3",
): RunSpec {
	if (input.recipe === "linear-regression") {
		return runSpecSchema.parse({
			version: 1,
			name: input.name,
			command: interpreter,
			args: ["-u", "-c", linearRegression],
			limits: { minFreeDiskGiB: SMALL_RUN_DISK_GIB },
		});
	}
	if (input.recipe === "lora") {
		return runSpecSchema.parse({
			version: 1,
			name: input.name,
			command: interpreter,
			args: [
				"-u",
				"-c",
				loraRecipe,
				`--model=${input.model}`,
				`--dataset=${input.dataset}`,
				`--steps=${input.steps}`,
				`--examples=${input.examples}`,
				`--rank=${input.rank}`,
				`--learning-rate=${input.learningRate}`,
				`--batch-size=${input.batchSize}`,
				`--accumulate=${input.accumulate}`,
				`--max-length=${input.maxLength}`,
			],
			seed: input.seed ?? 0,
			gpuCount: input.gpuCount,
			data: isDatasetFile(input.dataset) ? [input.dataset] : undefined,
			limits: { minFreeDiskGiB: LORA_DISK_GIB },
		});
	}

	const spec = runSpecSchema.parse({
		version: 1,
		name: input.name,
		command: input.command,
		args: input.args,
		gpuIds: input.gpuIds,
	});
	// The New run dialog sends the starter model as a script.
	return isTinyTextModelSpec(spec)
		? { ...spec, limits: { minFreeDiskGiB: SMALL_RUN_DISK_GIB } }
		: spec;
}
