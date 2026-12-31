import { isAbsolute } from "node:path";
import { trainingLimitsSchema } from "@anvil/core";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { localRun } from "../local-run";

/** This machine: Python, GPUs, limits and disk space. */
export const machineProcedures = {
	compute: localRun.query(async ({ ctx }) => ({
		interpreter: ctx.anvilRuns.pythonPath(),
		...(await ctx.anvilRuns.compute()),
		queue: ctx.anvilRuns.queue(),
		limits: ctx.anvilRuns.limits(),
	})),
	gpuHistory: localRun
		.input(z.object({ minutes: z.number().int().min(1).max(120) }))
		.query(({ ctx, input }) => ctx.anvilRuns.gpuHistory(input.minutes)),
	limits: localRun.query(({ ctx }) => ctx.anvilRuns.limits()),
	setLimits: localRun
		.input(trainingLimitsSchema.partial())
		.mutation(({ ctx, input }) => ctx.anvilRuns.setLimits(input)),
	setTrainingPython: localRun
		.input(
			z.object({
				interpreter: z
					.string()
					.max(2048)
					.refine((value) => isAbsolute(value) && !value.includes("\0"))
					.nullable(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			if (!(await ctx.anvilRuns.setPythonPath(input.interpreter))) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "That executable did not report a Python 3 version.",
				});
			}
			return { interpreter: ctx.anvilRuns.pythonPath() };
		}),
	trainingSetup: localRun.query(({ ctx }) =>
		ctx.anvilRuns.trainingSetup.status(ctx.anvilRuns.pythonPath() ?? "python3"),
	),
	startTrainingSetup: localRun.mutation(({ ctx }) => {
		// It takes minutes. The caller reads the status.
		void ctx.anvilRuns.trainingSetup.start();
		return { started: true };
	}),
	cancelTrainingSetup: localRun.mutation(({ ctx }) => {
		ctx.anvilRuns.trainingSetup.cancel();
		return { canceled: true };
	}),
	storage: localRun.query(async ({ ctx }) => {
		const [runs, models] = await Promise.all([
			ctx.anvilRuns.storage.summary(),
			ctx.anvilRuns.modelDownloads.list(),
		]);
		return {
			...runs,
			modelsBytes: models.reduce(
				(sum, { sizeBytes }) => sum + (sizeBytes ?? 0),
				0,
			),
		};
	}),
	runSizes: localRun.query(async ({ ctx }) =>
		(await ctx.anvilRuns.storage.runSizes()).map(({ id, bytes }) => ({
			id,
			bytes,
		})),
	),
	codeSpace: localRun.query(({ ctx }) => ctx.anvilRuns.storage.codeSpace()),
};
