import { z } from "zod";
import { isDatasetFile } from "../dataset-file";
import { loraRecipe } from "../lora-recipe";
import { runSpecSchema } from "../run-spec";
import { defineRecipe } from "./recipe";

export const LORA_DISK_GIB = 2;

export const loraRunSchema = z.object({
	recipe: z.literal("lora"),
	name: runSpecSchema.shape.name,
	model: z.string().trim().min(1).max(512),
	dataset: z.string().trim().min(1).max(512),
	steps: z.number().int().min(1).max(100_000).default(200),
	examples: z.number().int().min(4).max(1_000_000).default(1000),
	rank: z.number().int().min(1).max(256).default(16),
	learningRate: z.number().positive().max(1).default(0.0002),
	seed: runSpecSchema.shape.seed,
	gpuCount: z.literal(1).optional(),
});

export const lora = defineRecipe({
	schema: loraRunSchema,
	needs: "training-packages",
	takesGpu: true,
	readsDataset: true,
	rentedPackages: ["transformers", "peft", "datasets"],
	spec: (input, interpreter) =>
		runSpecSchema.parse({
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
			],
			seed: input.seed ?? 0,
			gpuCount: input.gpuCount,
			data: isDatasetFile(input.dataset) ? [input.dataset] : undefined,
			limits: { minFreeDiskGiB: LORA_DISK_GIB },
		}),
});
