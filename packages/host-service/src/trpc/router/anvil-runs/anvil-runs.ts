import { runSpecSchema } from "@anvil/core";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { RunInputError } from "../../../runtime/anvil-runs";
import { machineOnlyProcedure, router } from "../../index";

const localRun = machineOnlyProcedure.use(async ({ ctx, next }) => {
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
	const result = await next({ ctx: { anvilRuns: ctx.runtime.anvilRuns } });
	if (!result.ok && result.error.cause instanceof RunInputError) {
		throw new TRPCError({
			code: result.error.cause.code,
			message: result.error.cause.message,
		});
	}
	return result;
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
		.mutation(({ ctx, input }) =>
			ctx.anvilRuns.enqueue(input.projectId, input.spec, input.id),
		),
	cancel: localRun
		.input(runId)
		.mutation(({ ctx, input }) => ctx.anvilRuns.cancel(input.id)),
	devices: localRun.query(({ ctx }) => ctx.anvilRuns.devices()),
	resume: localRun
		.input(
			runId.extend({
				checkpoint: z.string().min(1).max(255),
				requestId: z.uuid().optional(),
			}),
		)
		.mutation(({ ctx, input }) =>
			ctx.anvilRuns.resume(input.id, input.checkpoint, input.requestId),
		),
	compare: localRun
		.input(z.object({ baselineId: z.uuid(), candidateId: z.uuid() }))
		.query(({ ctx, input }) =>
			ctx.anvilRuns.compare(input.baselineId, input.candidateId),
		),
	events: localRun
		.input(
			z
				.object({
					after: z.number().int().nonnegative().optional(),
					limit: z.number().int().min(1).max(100).default(25),
				})
				.optional(),
		)
		.query(({ ctx, input }) =>
			ctx.anvilRuns.events(input?.after, input?.limit ?? 25),
		),
});
