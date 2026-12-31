import { z } from "zod";
import { localRun } from "../local-run";
import { links, newRunId, runId, runLinks, startedBy } from "../run-input";

const sharedFolder = z.object({
	folder: z.string().min(1).max(4096),
	projectId: z.string().min(1),
});

/** Results that leave this machine, or come from another person. */
export const resultProcedures = {
	resultFiles: localRun
		.input(runId)
		.query(({ ctx, input }) =>
			ctx.anvilRuns.results.export(input.id, { write: false }),
		),
	exportResult: localRun
		.input(runId)
		.mutation(({ ctx, input }) =>
			ctx.anvilRuns.results.export(input.id, { write: true }),
		),
	uploadPlan: localRun
		.input(runId)
		.query(({ ctx, input }) => ctx.anvilRuns.results.uploadPlan(input.id)),
	uploadState: localRun
		.input(runId)
		.query(({ ctx, input }) => ctx.anvilRuns.uploads.state(input.id)),
	/** Always private, and only for a person: no agent tool or command calls it. */
	uploadResult: localRun
		.input(
			runId.extend({
				account: z.string().min(1).max(100),
				name: z.string().min(1).max(96),
				checkpoint: z.string().min(1).max(255).optional(),
			}),
		)
		.mutation(({ ctx, input: { id, ...target } }) =>
			ctx.anvilRuns.results.upload(id, target),
		),
	cancelUpload: localRun
		.input(runId)
		.mutation(({ ctx, input }) => ctx.anvilRuns.uploads.cancel(input.id)),
	/** Reads a folder that another person exported. Runs nothing. */
	openResult: localRun
		.input(sharedFolder)
		.query(({ ctx, input }) =>
			ctx.anvilRuns.results.openShared(input.folder, input.projectId),
		),
	rerunResult: localRun
		.input(
			runLinks.extend({
				...sharedFolder.shape,
				digest: z.string().length(64),
				newId: newRunId,
			}),
		)
		.mutation(({ ctx, input }) => {
			const { folder, projectId, digest, newId, ...rest } = input;
			return ctx.anvilRuns.launcher.rerunShared(folder, projectId, digest, {
				...links(rest, ctx.terminalAgentStore),
				startedBy: startedBy(rest),
				newId,
			});
		}),
};
