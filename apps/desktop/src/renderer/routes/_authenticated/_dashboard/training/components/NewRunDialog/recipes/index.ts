import type { RecipeId } from "@anvil/core";
import { linearRegressionForm } from "./linearRegression";
import { loraForm } from "./lora";
import { projectScriptForm } from "./projectScript";
import type { RecipeForm } from "./recipeForm";
import { tinyTextForm } from "./tinyText";

export type TrainingRecipe = RecipeId | "tiny-text";

/** The "Recipe" list, in its order. Each recipe of `@anvil/core` must have a form here. */
export const recipeForms: Record<TrainingRecipe, RecipeForm> = {
	lora: loraForm,
	"project-script": projectScriptForm,
	"tiny-text": tinyTextForm,
	"linear-regression": linearRegressionForm,
};

/** What was typed, for each recipe that was opened. */
export type RecipeDrafts = { [Recipe in TrainingRecipe]?: object };

export type { RecipeForm } from "./recipeForm";
