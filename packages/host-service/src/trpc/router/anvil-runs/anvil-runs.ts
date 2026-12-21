import { isAbsolute } from "node:path";
import { guidedRunSchema, guidedRunSpec, runSpecSchema } from "@anvil/core";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { AnvilRuns } from "../../../runtime/anvil-runs/anvil-runs";
import {
	hubRepoId,
	hubSearchInput,
	searchHub,
} from "../../../runtime/anvil-runs/hugging-face";
import {
	evaluationInput,
	evaluationSpec,
	playgroundInput,
} from "../../../runtime/anvil-runs/local-model";
import { readTinyTextCheckpoint } from "../../../runtime/anvil-runs/tiny-text-checkpoint";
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

async function tinyTextCheckpoint(runs: AnvilRuns, id: string | undefined) {
	if (!id) return undefined;
	if (runs.find(id)?.status !== "succeeded")
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "The completed training run is unavailable.",
		});
	try {
		const { path } = await runs.artifacts(id);
		return await readTinyTextCheckpoint(path);
	} catch {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "This run does not have a compatible tiny text checkpoint.",
		});
	}
}

export const anvilRunsRouter = router({
	models: localRun
		.input(hubSearchInput)
		.query(({ input }) => searchHub("models", input)),
	datasets: localRun
		.input(hubSearchInput)
		.query(({ input }) => searchHub("datasets", input)),
	modelDownloads: localRun.query(({ ctx }) =>
		ctx.anvilRuns.modelDownloads.list(),
	),
	downloadModel: localRun
		.input(z.object({ id: hubRepoId }))
		.mutation(({ ctx, input }) => {
			if (
				!ctx.anvilRuns.modelDownloads.start(
					input.id,
					ctx.anvilRuns.pythonPath() ?? undefined,
				)
			) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "Another model download is active.",
				});
			}
			return ctx.anvilRuns.modelDownloads.list();
		}),
	cancelModelDownload: localRun
		.input(z.object({ id: hubRepoId }))
		.mutation(({ ctx, input }) => {
			ctx.anvilRuns.modelDownloads.cancel(input.id);
			return ctx.anvilRuns.modelDownloads.list();
		}),
	proposals: localRun.query(({ ctx }) => ctx.anvilRuns.proposals()),
	proposal: localRun
		.input(runId)
		.query(({ ctx, input }) => ctx.anvilRuns.proposal(input.id) ?? null),
	propose: localRun
		.input(
			z.object({
				projectId: z.string().min(1),
				workspaceId: z.string().min(1).optional(),
				spec: runSpecSchema,
			}),
		)
		.mutation(({ ctx, input }) => {
			if (
				!ctx.anvilRuns.hasProject(input.projectId) ||
				(input.workspaceId &&
					!ctx.anvilRuns.workspacePath(input.projectId, input.workspaceId))
			) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "The project or workspace is unavailable on this host.",
				});
			}
			const proposal = ctx.anvilRuns.propose(
				input.projectId,
				input.workspaceId,
				input.spec,
			);
			return { ...proposal, anvilProposalId: proposal.id };
		}),
	resolveProposal: localRun
		.input(
			runId.extend({ approve: z.boolean(), spec: runSpecSchema.optional() }),
		)
		.mutation(({ ctx, input }) =>
			input.approve
				? ctx.anvilRuns.approve(input.id, input.spec)
				: ctx.anvilRuns.decline(input.id),
		),
	playground: localRun
		.input(playgroundInput)
		.mutation(async ({ ctx, input, signal }) => {
			if (ctx.anvilRuns.queue().active > 0) {
				throw new TRPCError({
					code: "CONFLICT",
					message:
						"A training run is active on this host. Wait for it to finish before generating text.",
				});
			}
			const checkpoint = await tinyTextCheckpoint(
				ctx.anvilRuns,
				input.checkpointRunId,
			);
			let result: Awaited<ReturnType<typeof ctx.anvilRuns.playground.generate>>;
			try {
				result = await ctx.anvilRuns.playground.generate(
					input,
					signal,
					ctx.anvilRuns.pythonPath() ?? undefined,
					checkpoint,
				);
			} catch {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message:
						"Could not load or run this model. Download a compatible Safetensors text model, and check that Python 3, PyTorch, and Transformers are installed.",
				});
			}
			if (!result)
				throw new TRPCError({
					code: "CONFLICT",
					message: "Another generation is active.",
				});
			return result;
		}),
	evaluate: localRun
		.input(
			evaluationInput.extend({ id: z.uuid(), projectId: z.string().min(1) }),
		)
		.mutation(async ({ ctx, input }) => {
			if (!ctx.anvilRuns.hasProject(input.projectId)) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "The project is unavailable on this host.",
				});
			}
			return ctx.anvilRuns.enqueue(
				input.projectId,
				evaluationSpec(
					input,
					ctx.anvilRuns.pythonPath() ?? undefined,
					await tinyTextCheckpoint(ctx.anvilRuns, input.checkpointRunId),
				),
				input.id,
				{
					configuration: { recipe: "evaluation", model: input.model },
					provenance: await ctx.anvilRuns.provenance(
						input.projectId,
						undefined,
					),
				},
			);
		}),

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
	compute: localRun.query(async ({ ctx }) => ({
		interpreter: ctx.anvilRuns.pythonPath(),
		...(await ctx.anvilRuns.compute()),
		queue: ctx.anvilRuns.queue(),
	})),
	list: localRun.query(({ ctx }) => ctx.anvilRuns.listWithMetrics()),
	get: localRun.input(runId).query(async ({ ctx, input }) => {
		const run = ctx.anvilRuns.find(input.id);
		if (!run)
			throw new TRPCError({
				code: "NOT_FOUND",
				message: "Training run not found.",
			});
		const [artifacts, progress] = await Promise.all([
			ctx.anvilRuns.artifacts(run.id),
			ctx.anvilRuns.progress(run.id),
		]);
		return { ...run, artifacts, progress };
	}),
	launch: localRun
		.input(
			z.object({
				id: z.uuid().optional(),
				projectId: z.string().min(1),
				spec: runSpecSchema,
				workspaceId: z.string().min(1).optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			if (!ctx.anvilRuns.hasProject(input.projectId)) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "The project is unavailable on this host.",
				});
			}
			if (
				input.workspaceId &&
				!ctx.anvilRuns.workspacePath(input.projectId, input.workspaceId)
			) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "The workspace is unavailable in this project.",
				});
			}
			return ctx.anvilRuns.enqueue(input.projectId, input.spec, input.id, {
				provenance: await ctx.anvilRuns.provenance(
					input.projectId,
					input.workspaceId,
				),
			});
		}),
	launchGuided: localRun
		.input(
			z.object({
				id: z.uuid(),
				projectId: z.string().min(1),
				run: guidedRunSchema,
			}),
		)
		.mutation(async ({ ctx, input }) => {
			if (!ctx.anvilRuns.hasProject(input.projectId)) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "The project is unavailable on this host.",
				});
			}
			if (
				input.run.recipe === "linear-regression" &&
				!(await ctx.anvilRuns.compute()).python
			) {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message: "The built-in recipe requires Python 3.",
				});
			}
			return ctx.anvilRuns.enqueue(
				input.projectId,
				guidedRunSpec(input.run, ctx.anvilRuns.pythonPath() ?? undefined),
				input.id,
				{
					provenance: await ctx.anvilRuns.provenance(
						input.projectId,
						undefined,
					),
					configuration:
						input.run.recipe === "linear-regression"
							? { recipe: input.run.recipe }
							: {
									recipe: input.run.recipe,
									model: input.run.model,
									dataset: input.run.dataset,
								},
				},
			);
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
