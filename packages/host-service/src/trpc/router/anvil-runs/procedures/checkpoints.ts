import { z } from "zod";
import { localRun } from "../local-run";
import { runId } from "../run-input";

/** Checkpoints of every run. */
export const checkpointProcedures = {
	checkpoints: localRun.query(({ ctx }) => ctx.anvilRuns.checkpoints.open()),
	keepCheckpoint: localRun
		.input(
			runId.extend({ name: z.string().min(1).max(255), keep: z.boolean() }),
		)
		.mutation(({ ctx, input }) =>
			ctx.anvilRuns.checkpoints.keep(input.id, input.name, input.keep),
		),
	removeCheckpoint: localRun
		.input(runId.extend({ name: z.string().min(1).max(255) }))
		.mutation(({ ctx, input }) =>
			ctx.anvilRuns.removeCheckpoint(input.id, input.name),
		),
	oldCheckpoints: localRun.query(({ ctx }) =>
		ctx.anvilRuns.removeOldCheckpoints({ onlyList: true }),
	),
	removeOldCheckpoints: localRun.mutation(({ ctx }) =>
		ctx.anvilRuns.removeOldCheckpoints({ onlyList: false }),
	),
};
