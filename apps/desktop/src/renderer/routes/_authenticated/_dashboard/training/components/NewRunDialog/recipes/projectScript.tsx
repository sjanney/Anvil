import { type RunSpec, suggestRunName } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import {
	ProjectScriptFields,
	SCRIPT_DEFAULTS,
	type ScriptDraft,
} from "../components/ProjectScriptFields";
import { defineForm } from "./recipeForm";

/** The form has no field for these, so it would lose them. */
const hasMoreThanForm = ({ args, gpuIds, gpuCount, seed, data }: RunSpec) =>
	args.some((arg) => arg === "" || /[\r\n]/.test(arg)) ||
	gpuIds.length > 1 ||
	gpuCount !== undefined ||
	seed !== undefined ||
	!!data?.length;

export const projectScriptForm = defineForm<ScriptDraft>({
	name: <Trans>Run a project script</Trans>,
	empty: SCRIPT_DEFAULTS,
	needsPython: false,
	Fields: ProjectScriptFields,
	suggestName: ({ model, dataset }) => suggestRunName(model, dataset),
	toRun: ({ command, args, model, dataset, device }, { isRemote }) => ({
		recipe: "project-script",
		command,
		args: args.split(/\r?\n/).filter((line) => line !== ""),
		gpuIds: isRemote || device === "cpu" ? [] : [Number(device)],
		model: model.trim() || undefined,
		dataset: dataset.trim() || undefined,
	}),
	fromRun: ({ spec, configuration }) =>
		hasMoreThanForm(spec)
			? null
			: {
					command: spec.command,
					args: spec.args.join("\n"),
					model: configuration.model ?? "",
					dataset: configuration.dataset ?? "",
					device: spec.gpuIds.length ? String(spec.gpuIds[0]) : "cpu",
				},
	device: (run, compute) => {
		if (run.recipe !== "project-script" || run.gpuIds.length === 0)
			return compute?.appleGpu?.name;
		const [chosen] = run.gpuIds;
		return (
			compute?.gpus.find(({ id }) => id === chosen)?.name ??
			run.gpuIds.join(", ")
		);
	},
});
