import { loraRunSchema, suggestRunName } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import {
	FINE_TUNE_DEFAULTS,
	type FineTuneDraft,
	FineTuneFields,
} from "../components/FineTuneFields";
import { defineForm } from "./recipeForm";

const flag = (args: readonly string[], name: string) =>
	args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);

export const loraForm = defineForm<FineTuneDraft>({
	name: <Trans>Fine-tune a language model</Trans>,
	empty: FINE_TUNE_DEFAULTS,
	needsPython: true,
	Fields: FineTuneFields,
	suggestName: ({ model, dataset }) => suggestRunName(model, dataset),
	toRun: (values) => ({ ...values, recipe: "lora" }),
	fromRun: ({ spec }) => {
		const read = (name: string) => flag(spec.args, name);
		const { data } = loraRunSchema.safeParse({
			recipe: "lora",
			name: spec.name,
			model: read("model"),
			dataset: read("dataset"),
			steps: Number(read("steps")),
			examples: Number(read("examples")),
			rank: Number(read("rank")),
			learningRate: Number(read("learning-rate")),
			seed: spec.seed,
		});
		if (!data) return null;
		const { recipe: _recipe, name: _name, ...values } = data;
		return values;
	},
	device: (_, compute) => compute?.gpus[0]?.name ?? compute?.appleGpu?.name,
	facts: ({ steps, examples }) => [
		{ key: "steps", label: <Trans>Training steps</Trans>, value: steps },
		{
			key: "examples",
			label: <Trans>Most examples to use</Trans>,
			value: examples,
		},
	],
});
