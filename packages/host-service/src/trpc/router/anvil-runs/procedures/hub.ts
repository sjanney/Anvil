import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
	hubRepoId,
	hubSearchInput,
	previewDataset,
	readDownloadSize,
	readHubModel,
	searchHub,
} from "../../../../runtime/anvil-runs/hugging-face";
import { localRun } from "../local-run";

/** Models and datasets on Hugging Face, and the models on this machine. */
export const hubProcedures = {
	models: localRun
		.input(hubSearchInput)
		.query(({ input }) => searchHub("models", input)),
	model: localRun
		.input(z.object({ id: hubRepoId }))
		.query(({ input }) => readHubModel(input.id)),
	modelSize: localRun
		.input(z.object({ id: hubRepoId }))
		.query(async ({ input }) => ({ bytes: await readDownloadSize(input.id) })),
	datasets: localRun
		.input(hubSearchInput)
		.query(({ input }) => searchHub("datasets", input)),
	datasetPreview: localRun
		.input(z.object({ id: hubRepoId }))
		.query(({ input }) => previewDataset(input.id)),
	datasetCheck: localRun
		.input(
			z.object({
				projectId: z.string(),
				workspaceId: z.string().optional(),
				dataset: z
					.string()
					.trim()
					.min(1)
					.max(2048)
					.refine((value) => !value.startsWith("-") && !value.includes("\0")),
			}),
		)
		.query(({ ctx, input }) =>
			ctx.anvilRuns.checkDataset(input, input.dataset),
		),
	modelDownloads: localRun.query(({ ctx }) =>
		ctx.anvilRuns.modelDownloads.list(),
	),
	downloadModel: localRun
		.input(z.object({ id: hubRepoId }))
		.mutation(({ ctx, input }) => {
			ctx.anvilRuns.modelDownloads.start(
				input.id,
				ctx.anvilRuns.pythonPath() ?? undefined,
			);
			return ctx.anvilRuns.modelDownloads.list();
		}),
	cancelModelDownload: localRun
		.input(z.object({ id: hubRepoId }))
		.mutation(({ ctx, input }) => {
			ctx.anvilRuns.modelDownloads.cancel(input.id);
			return ctx.anvilRuns.modelDownloads.list();
		}),
	removeModel: localRun
		.input(z.object({ id: hubRepoId }))
		.mutation(async ({ ctx, input }) => {
			if (!(await ctx.anvilRuns.removeModel(input.id)))
				throw new TRPCError({
					code: "CONFLICT",
					message:
						"This model is downloading or waiting. Cancel the download first.",
				});
			return ctx.anvilRuns.modelDownloads.list();
		}),
};
