import { z } from "zod";
import { runSpecSchema, SMALL_RUN_DISK_GIB } from "../run-spec";
import { isTinyTextModelSpec } from "../tiny-text-model";
import { defineRecipe } from "./recipe";

export const projectScript = defineRecipe({
	schema: z.object({
		recipe: z.literal("project-script"),
		name: runSpecSchema.shape.name,
		command: runSpecSchema.shape.command,
		args: runSpecSchema.shape.args,
		gpuIds: runSpecSchema.shape.gpuIds,
		model: z.string().trim().max(512).optional(),
		dataset: z.string().trim().max(512).optional(),
	}),
	spec: ({ name, command, args, gpuIds }) => {
		const spec = runSpecSchema.parse({
			version: 1,
			name,
			command,
			args,
			gpuIds,
		});
		// The New run dialog sends the starter model as a script.
		return isTinyTextModelSpec(spec)
			? { ...spec, limits: { minFreeDiskGiB: SMALL_RUN_DISK_GIB } }
			: spec;
	},
});
