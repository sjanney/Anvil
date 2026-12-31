import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
	evaluationInput,
	evaluationScoring,
	evaluationSpec,
} from "../../../../runtime/anvil-runs/local-model";
import {
	testSetInput,
	testSetRef,
} from "../../../../runtime/anvil-runs/test-sets";
import { router } from "../../../index";
import { localRun } from "../local-run";
import { links, runId, runLinks, startedBy, withNotice } from "../run-input";

/** Scores of a model, and the test sets for them. */
export const evaluationProcedures = {
	evaluate: localRun
		.input(
			evaluationInput.extend({
				/** Without these, the test set gives them. */
				examples: evaluationInput.shape.examples.optional(),
				scoring: evaluationScoring.optional(),
				testSet: testSetRef.optional(),
				...runLinks.shape,
				id: z.uuid(),
				projectId: z.string().min(1),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			if (!ctx.anvilRuns.folders.project(input.projectId)) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "The project is unavailable on this host.",
				});
			}
			const saved = input.testSet
				? ctx.anvilRuns.testSets.get(input.testSet)
				: undefined;
			const examples = input.examples ?? saved?.examples;
			if (!examples || (input.examples && saved))
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Give examples or a test set, not both.",
				});
			const scoring = input.scoring ?? saved?.scoring ?? "exact";
			const maxTokens = input.maxTokens ?? saved?.maxTokens ?? undefined;
			// Scores with other settings do not compare with those of the test set.
			const testSet =
				saved &&
				saved.scoring === scoring &&
				(saved.maxTokens ?? undefined) === maxTokens
					? `${saved.name}@${saved.version}`
					: undefined;
			const linked = links(input, ctx.terminalAgentStore);
			if (!input.experimentId && input.checkpointRunId && testSet)
				linked.experimentId = ctx.anvilRuns.experiments.judgedBy(
					input.checkpointRunId,
					testSet,
				);
			const source = await ctx.anvilRuns.checkpoints.modelSource(input);
			const run = await ctx.anvilRuns.launcher.launch(
				{ projectId: input.projectId },
				evaluationSpec(
					{
						...input,
						examples,
						scoring,
						maxTokens,
					},
					source,
					ctx.anvilRuns.pythonPath() ?? undefined,
					await ctx.anvilRuns.evaluationGpuCount(source),
				),
				{
					...linked,
					id: input.id,
					startedBy: startedBy(input),
					configuration: {
						recipe: "evaluation",
						model: input.checkpoint
							? `${ctx.anvilRuns.find(input.checkpointRunId ?? "")?.spec.name} / ${input.checkpoint}`
							: input.model,
						testSet,
						scoredRunId: input.checkpointRunId,
					},
				},
			);
			return run && withNotice(run, input, linked);
		}),
	answers: localRun
		.input(runId)
		.query(({ ctx, input }) => ctx.anvilRuns.outputs.answers(input.id)),
	testSets: router({
		list: localRun.query(({ ctx }) => ctx.anvilRuns.testSets.list()),
		get: localRun
			.input(z.object({ ref: testSetRef }))
			.query(({ ctx, input }) => ctx.anvilRuns.testSets.get(input.ref)),
		save: localRun
			.input(testSetInput)
			.mutation(({ ctx, input }) => ctx.anvilRuns.testSets.save(input)),
		remove: localRun
			.input(testSetInput.pick({ name: true }))
			.mutation(({ ctx, input }) => {
				if (!ctx.anvilRuns.testSets.remove(input.name))
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "There is no test set with this name.",
					});
				return { removed: true };
			}),
	}),
};
