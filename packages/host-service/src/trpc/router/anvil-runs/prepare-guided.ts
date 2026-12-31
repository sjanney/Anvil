import {
	type GuidedRun,
	guidedRunConfiguration,
	guidedRunSchema,
	guidedRunSpec,
	isDatasetFile,
	type RunSpec,
	recipeOf,
	runPlaceSchema,
} from "@anvil/core";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { remotePlace } from "../../../runtime/anvil-places/places";
import type { AnvilRuns } from "../../../runtime/anvil-runs/anvil-runs";
import { assertLoraPackages } from "../../../runtime/anvil-runs/lora-packages";
import { assertData, assertTarget, runLinks } from "./run-input";

export const guidedInput = runLinks.extend({
	projectId: z.string().min(1),
	workspaceId: z.string().min(1).optional(),
	run: guidedRunSchema,
	place: runPlaceSchema.optional(),
	maxMinutes: z.number().int().min(1).optional(),
});

type GuidedRequest = z.output<typeof guidedInput>;

function withTimeLimit(spec: RunSpec, maxMinutes: number | undefined): RunSpec {
	return maxMinutes
		? { ...spec, limits: { ...spec.limits, maxMinutes } }
		: spec;
}

/** Checks what a recipe needs, and builds its spec with what Anvil remembers of it. */
export async function prepareGuided(
	runs: AnvilRuns,
	{ run, place, maxMinutes, ...target }: GuidedRequest,
) {
	assertTarget(runs, target);
	const recipe = recipeOf(run);
	const remote = remotePlace(place);
	const local =
		!remote && (recipe?.needs === "python" || recipe?.takesGpu)
			? await runs.compute()
			: null;
	// The spec says python3, and each machine runs its own in its place.
	const interpreter = remote ? undefined : (runs.pythonPath() ?? undefined);
	const input: GuidedRun = { ...run };
	if (!remote) {
		if (recipe?.needs === "python" && !local?.python)
			throw new TRPCError({
				code: "PRECONDITION_FAILED",
				message: "The built-in recipe requires Python 3.",
			});
		if (recipe?.readsDataset && "dataset" in input && input.dataset)
			input.dataset = findDataset(runs, target, input.dataset);
		if (recipe?.needs === "training-packages")
			await assertLoraPackages(interpreter);
	}
	// launch checks that another machine can do the run.
	const hasGpu =
		remote?.kind === "ssh"
			? !!runs.places.machines.require(remote.machineId).lastCheck?.gpus.length
			: !!remote || !!local?.gpus.length;
	if (recipe?.takesGpu && hasGpu) Object.assign(input, { gpuCount: 1 });
	const spec = guidedRunSpec(input, interpreter);
	if (remote) assertData(runs, { ...target, place }, spec);
	return {
		spec: withTimeLimit(spec, maxMinutes),
		configuration: guidedRunConfiguration(input),
	};
}

function findDataset(
	runs: AnvilRuns,
	target: { projectId: string; workspaceId?: string },
	dataset: string,
) {
	if (!isDatasetFile(dataset)) return dataset;
	const found = runs.folders.findData(target, dataset);
	if (found) return found;
	throw new TRPCError({
		code: "PRECONDITION_FAILED",
		message: `The dataset file does not exist: ${dataset}. Give a path relative to the project, or a full path.`,
	});
}
