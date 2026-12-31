import { experimentStartSchema } from "@anvil/core";
import { z } from "zod";
import { router } from "../../../index";
import { localRun } from "../local-run";
import { assertTarget, byAgent, note, runId } from "../run-input";

/** Experiments and their reports. */
export const experimentProcedures = {
	experiments: router({
		start: localRun
			.input(
				experimentStartSchema.extend({
					projectId: z.string().min(1),
					workspaceId: z.string().min(1).optional(),
				}),
			)
			.mutation(({ ctx, input: { projectId, workspaceId, ...input } }) => {
				assertTarget(ctx.anvilRuns, { projectId, workspaceId });
				return ctx.anvilRuns.experiments.start(projectId, workspaceId, input);
			}),
		list: localRun
			.input(z.object({ projectId: z.string().min(1).optional() }))
			.query(({ ctx, input }) =>
				ctx.anvilRuns.experiments.list(input.projectId).map((experiment) => ({
					...experiment,
					/** Since when it needs the user: nothing runs and its agent stopped. */
					stalledAt:
						ctx.runtime.experimentWatch?.stalledAt(experiment.id) ?? null,
				})),
			),
		get: localRun
			.input(runId)
			.query(({ ctx, input }) => ctx.anvilRuns.experiments.get(input.id)),
		/** One page about the experiment, in Markdown. */
		report: localRun.input(runId).query(({ ctx, input }) =>
			ctx.anvilRuns.results.experimentReport(input.id, {
				stalledAt: ctx.runtime.experimentWatch?.stalledAt(input.id) ?? null,
				write: false,
			}),
		),
		/** Saves the report as report.md, and returns its path. */
		saveReport: localRun.input(runId).mutation(({ ctx, input }) =>
			ctx.anvilRuns.results.experimentReport(input.id, {
				stalledAt: ctx.runtime.experimentWatch?.stalledAt(input.id) ?? null,
				write: true,
			}),
		),
		setBaseline: localRun
			.input(runId.extend({ runId: z.uuid() }))
			.mutation(({ ctx, input }) =>
				ctx.anvilRuns.experiments.setBaseline(input.id, input.runId),
			),
		finish: localRun
			.input(runId.extend({ conclusion: note.min(1), ...byAgent }))
			.mutation(({ ctx, input }) =>
				ctx.anvilRuns.experiments.finish(
					input.id,
					input.conclusion,
					input.terminalId,
				),
			),
		stop: localRun
			.input(runId.extend(byAgent))
			.mutation(({ ctx, input }) =>
				ctx.anvilRuns.experiments.stop(input.id, input.terminalId),
			),
	}),
};
