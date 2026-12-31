import { z } from "zod";
import { localRun } from "../local-run";
import { runId } from "../run-input";

/** The code that a run saved. */
export const codeProcedures = {
	filesToSave: localRun
		.input(
			z.object({
				projectId: z.string().min(1),
				workspaceId: z.string().min(1).optional(),
			}),
		)
		.query(({ ctx, input }) => ctx.anvilRuns.code.filesToSave(input)),
	savedFiles: localRun
		.input(runId)
		.query(({ ctx, input }) => ctx.anvilRuns.code.savedFiles(input.id)),
	codeDiff: localRun
		.input(runId.extend({ from: z.uuid() }))
		.query(({ ctx, input }) => ctx.anvilRuns.code.diff(input.id, input.from)),
	createBranch: localRun
		.input(runId)
		.mutation(({ ctx, input }) => ctx.anvilRuns.code.createBranch(input.id)),
};
