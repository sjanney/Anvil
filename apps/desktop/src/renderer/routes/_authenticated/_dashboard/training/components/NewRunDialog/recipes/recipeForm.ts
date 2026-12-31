import type {
	GuidedRun,
	RunConfiguration,
	RunSpec,
	TrainingCompute,
} from "@anvil/core";
import type { ComponentType, ReactNode } from "react";
import type { Issue } from "../../FieldIssue";

export interface RecipeFieldsProps<Values> {
	value: Values;
	onChange: (value: Values) => void;
	/** What is wrong, by field. */
	issues: Record<string, Issue>;
	compute?: TrainingCompute | null;
	/** Another machine picks its own device. */
	isRemote: boolean;
	downloadedModels: string[];
}

/** One choice in the "Recipe" list of the New run dialog, with its form. */
export interface RecipeForm<Values extends object = object> {
	name: ReactNode;
	empty: Values;
	needsPython: boolean;
	Fields: ComponentType<RecipeFieldsProps<Values>>;
	suggestName: (values: Values) => string;
	/** The settings of the run, without its name. The schema of the recipe checks them. */
	toRun: (
		values: Values,
		host: { isRemote: boolean; python: string | undefined },
	) => { recipe: GuidedRun["recipe"] } & Record<string, unknown>;
	/** The form for a run like this one. Null when the form would lose a setting. */
	fromRun?: (run: {
		spec: RunSpec;
		configuration: RunConfiguration;
	}) => Values | null;
	/** The device on this machine. Without a name, it is the CPU. */
	device?: (
		run: GuidedRun,
		compute: TrainingCompute | null | undefined,
	) => string | undefined;
	/** More numbers for the review. */
	facts?: (
		values: Values,
	) => { key: string; label: ReactNode; value: number }[];
}

/** Checks a form against its own values. The dialog treats every form the same. */
export const defineForm = <Values extends object>(form: RecipeForm<Values>) =>
	form as unknown as RecipeForm;
