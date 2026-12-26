import { guidedRunSchema, type RunPlace, type RunSpec } from "@anvil/core";
import type { RunRecord } from "../../../../../../types";

/** The key of a place in the "Run on" list of the New run dialog. */
const placeOf = (place: RunPlace | null | undefined) =>
	place?.kind === "ssh"
		? place.machineId
		: place?.kind === "provider"
			? `${place.provider}:${place.gpuType}`
			: "local";

const flag = (args: readonly string[], name: string) =>
	args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);

/** The script form has no field for these, so it would lose them. */
const hasMoreThanForm = ({ args, gpuIds, gpuCount, seed, data }: RunSpec) =>
	args.some((arg) => arg === "" || /[\r\n]/.test(arg)) ||
	gpuIds.length > 1 ||
	gpuCount !== undefined ||
	seed !== undefined ||
	!!data?.length;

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
	const guided = { ...common, minutes: spec.limits?.maxMinutes ?? null };
	if (configuration?.recipe === "lora") {
		const read = (name: string) => flag(spec.args, name);
		const run = guidedRunSchema.safeParse({
			recipe: "lora",
			name: spec.name,
			model: read("model"),
			dataset: read("dataset"),
			steps: Number(read("steps")),
			examples: Number(read("examples")),
			rank: Number(read("rank")),
			learningRate: Number(read("learning-rate")),
			seed: spec.seed,
		}).data;
		if (run?.recipe === "lora") {
			const { recipe, name: _name, ...fineTune } = run;
			return { ...guided, recipe, fineTune };
		}
	}
	if (configuration?.recipe === "linear-regression")
		return { ...guided, recipe: "linear-regression" };
	if (configuration?.recipe === "project-script" && !hasMoreThanForm(spec))
		return {
			...guided,
			recipe: "project-script",
			command: spec.command,
			args: spec.args.join("\n"),
			model: configuration.model ?? "",
			dataset: configuration.dataset ?? "",
			device: spec.gpuIds.length ? String(spec.gpuIds[0]) : "cpu",
		};
	return { ...common, advanced: true };
}
