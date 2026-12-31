import type { z } from "zod";
import type { RunSpec } from "../run-spec";

/** A way to train that Anvil turns into a run spec. Add one in `recipes/index.ts`. */
export interface Recipe<Schema extends z.ZodObject = z.ZodObject> {
	/** The settings that a person or an agent gives. `recipe` names it. */
	readonly schema: Schema;
	/** What a machine must have before the run starts. A script brings its own. */
	readonly needs?: "python" | "training-packages";
	/** Takes one GPU when the machine has one. */
	readonly takesGpu?: boolean;
	/** `dataset` is a file of the project or a dataset on Hugging Face. */
	readonly readsDataset?: boolean;
	/** What pip installs on a rented machine, whose image has only PyTorch. */
	readonly rentedPackages?: readonly string[];
	spec(input: z.output<Schema>, interpreter: string): RunSpec;
}

/** Keeps the types of the settings, which `spec` reads. */
export const defineRecipe = <Schema extends z.ZodObject>(
	recipe: Recipe<Schema>,
): Recipe<Schema> => recipe;
