import { z } from "zod";
import type { RunConfiguration, RunSpec } from "../run-spec";
import { linearRegression } from "./linear-regression";
import { lora } from "./lora";
import { projectScript } from "./project-script";
import type { Recipe } from "./recipe";

/** Every recipe. The host, the CLI and the desktop read what they need from here. */
export const recipes = {
	"linear-regression": linearRegression,
	lora,
	"project-script": projectScript,
};

export type RecipeId = keyof typeof recipes;
export const recipeIds = Object.keys(recipes) as [RecipeId, ...RecipeId[]];

type RecipeSchema = (typeof recipes)[RecipeId]["schema"];

export const guidedRunSchema = z.discriminatedUnion(
	"recipe",
	Object.values(recipes).map(({ schema }) => schema) as [
		RecipeSchema,
		...RecipeSchema[],
	],
);
export type GuidedRun = z.output<typeof guidedRunSchema>;

/** The recipe of a run. An evaluation has none, and neither has a run from a spec. */
export function recipeOf(
	run: { recipe?: string } | null | undefined,
): Recipe | undefined {
	const id = recipeIds.find((known) => known === run?.recipe);
	return id && (recipes[id] as unknown as Recipe);
}

export function guidedRunSpec(
	input: GuidedRun,
	interpreter = "python3",
): RunSpec {
	return (recipes[input.recipe] as unknown as Recipe).spec(input, interpreter);
}

/** What Anvil remembers of the settings of a run. */
export function guidedRunConfiguration(run: GuidedRun): RunConfiguration {
	return {
		recipe: run.recipe,
		...("model" in run && { model: run.model }),
		...("dataset" in run && { dataset: run.dataset }),
	};
}

export { LORA_DISK_GIB, loraRunSchema } from "./lora";
export type { Recipe } from "./recipe";
