import { runAlertSchema, runLabelsSchema } from "@anvil/core";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { localRun } from "../local-run";
import { byAgent, links, note, runId } from "../run-input";

/** Runs that exist: read, label, cancel and delete them. */
export const recordProcedures = {
	list: localRun
		.input(
			z
				.object({
					limit: z.number().int().min(1).max(5000),
					/** Adds pinned runs that are older than the limit allows. */
					withPinned: z.boolean().optional(),
				})
				.optional(),
		)
		.query(({ ctx, input }) =>
			ctx.anvilRuns.outputs.listWithMetrics(input?.limit, input?.withPinned),
		),
	get: localRun.input(runId).query(async ({ ctx, input }) => {
		const run = ctx.anvilRuns.find(input.id);
		if (!run)
			throw new TRPCError({
				code: "NOT_FOUND",
				message: "Training run not found.",
			});
		const { path, metrics, ...progress } = await ctx.anvilRuns.outputs.progress(
			run.id,
		);
		const checkpoints = progress.checkpoints.map(({ name }) => name);
		return { ...run, artifacts: { path, metrics, checkpoints }, progress };
	}),
	note: localRun
		.input(
			runId.extend({
				hypothesis: note.optional(),
				conclusion: note.optional(),
			}),
		)
		.mutation(({ ctx, input: { id, ...notes } }) =>
			ctx.anvilRuns.note(id, notes),
		),
	label: localRun
		.input(runId.extend(runLabelsSchema.shape))
		.mutation(({ ctx, input: { id, ...labels } }) =>
			ctx.anvilRuns.label(id, labels),
		),
	/** One message to the agent while the run still trains. */
	alert: localRun
		.input(runId.extend({ alert: runAlertSchema, ...byAgent }))
		.mutation(async ({ ctx, input: { id, alert, terminalId } }) => {
			const { notify } = links({ terminalId }, ctx.terminalAgentStore);
			if (!notify || !ctx.runtime.runAlerts)
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message:
						"This did not come from an open agent session in Anvil, so no message can be sent. Read the run with: anvil run get <run id>",
				});
			await ctx.runtime.runAlerts.set(id, notify, alert);
			return {
				id,
				alert,
				message:
					"Anvil sends you one message at the first condition that is met, and another when the run ends. End your turn, and do not poll.",
			};
		}),
	cancel: localRun.input(runId.extend(byAgent)).mutation(({ ctx, input }) => {
		const run = ctx.anvilRuns.cancel(input.id, input.terminalId);
		if (!run)
			throw new TRPCError({
				code: "NOT_FOUND",
				message: "Training run not found.",
			});
		return run;
	}),
	remove: localRun
		.input(runId)
		.mutation(({ ctx, input }) => ctx.anvilRuns.remove(input.id)),
};
