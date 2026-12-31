import { type RunPlace, recipeOf } from "@anvil/core";
import type { RunRecord } from "../../../../../../types";
import { recipeForms } from "../../../../../NewRunDialog/recipes";

/** The key of a place in the "Run on" list of the New run dialog. */
const placeOf = (place: RunPlace | null | undefined) =>
	place?.kind === "ssh"
		? place.machineId
		: place?.kind === "provider"
			? `${place.provider}:${place.gpuType}`
			: "local";

/** Fills the New run dialog with the settings of a run. Without a form that fits, it is the run spec. */
export function changeRunDrafts({
	spec,
	place,
	projectId,
	configuration,
}: Pick<RunRecord, "spec" | "place" | "projectId" | "configuration">): Record<
	string,
	unknown
> {
	const { resume: _resume, ...fromStart } = spec;
	const common = {
		projectId,
		place: placeOf(place),
		name: spec.name,
		spec: JSON.stringify(fromStart, null, 2),
	};
	const recipe = recipeOf(configuration) && configuration?.recipe;
	const values =
		configuration && recipe && recipe !== "evaluation"
			? recipeForms[recipe].fromRun?.({ spec, configuration })
			: null;
	return recipe && values
		? {
				...common,
				minutes: spec.limits?.maxMinutes ?? null,
				recipe,
				forms: { [recipe]: values },
			}
		: { ...common, advanced: true };
}
