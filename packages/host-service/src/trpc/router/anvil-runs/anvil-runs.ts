import { runSpecSchema } from "@anvil/core";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { machineOnlyProcedure, router } from "../../index";

const localRun = machineOnlyProcedure.use(({ ctx, next }) => {
	if (
		!ctx.isLocalCaller ||
		!ctx.runtime.anvilRuns ||
		process.platform === "win32"
	) {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "Training runs require a local macOS or Linux host.",
		});
	}
	return next({ ctx: { anvilRuns: ctx.runtime.anvilRuns } });
});

const runId = z.object({ id: z.uuid() });

export const anvilRunsRouter = router({
	list: localRun.query(({ ctx }) => ctx.anvilRuns.list()),
	get: localRun.input(runId).query(async ({ ctx, input }) => {
		const run = ctx.anvilRuns.find(input.id);
		if (!run)
			throw new TRPCError({
				code: "NOT_FOUND",
				message: "Training run not found.",
			});
		return { ...run, artifacts: await ctx.anvilRuns.artifacts(run.id) };
	}),
	launch: localRun
		.input(
			z.object({
				id: z.uuid().optional(),
				projectId: z.string().min(1),
				spec: runSpecSchema,
			}),
		)
		.mutation(({ ctx, input }) => {
			if (!ctx.anvilRuns.hasProject(input.projectId)) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "The project is unavailable on this host.",
				});
			}
			return ctx.anvilRuns.enqueue(input.projectId, input.spec, input.id);
		}),
	cancel: localRun.input(runId).mutation(({ ctx, input }) => {
		const run = ctx.anvilRuns.cancel(input.id);
		if (!run)
			throw new TRPCError({
				code: "NOT_FOUND",
				message: "Training run not found.",
			});
		return run;
	}),
});
