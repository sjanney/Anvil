import { isAbsolute } from "node:path";
import {
	experimentInputSchema,
	guidedRunSchema,
	guidedRunSpec,
	runSpecSchema,
	trainingLimitsSchema,
} from "@anvil/core";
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
import { TrainingError } from "../../../runtime/anvil-runs/training-error";
import type { TerminalAgentStore } from "../../../terminal-agents/store";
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
	if (!result.ok && result.error.cause instanceof TrainingError) {
		const { code, message } = result.error.cause;
		throw new TRPCError({ code, message });
	}
	return result;
});

const runId = z.object({ id: z.uuid() });
const note = z.string().trim().max(4000);
const runLinks = z.object({
	experimentId: z.uuid().optional(),
	hypothesis: note.optional(),
	/** Terminal of the agent that Anvil wakes when the run ends. */
	terminalId: z.string().min(1).max(200).optional(),
});

function links(
	{ terminalId, ...rest }: z.output<typeof runLinks>,
	store: TerminalAgentStore,
) {
	const agent = terminalId
		? store.getChatOrTerminalAgent(terminalId)
		: undefined;
	return { ...rest, notify: agent?.endedAt === undefined ? agent : undefined };
}

function assertTarget(
	runs: AnvilRuns,
	{ projectId, workspaceId }: { projectId: string; workspaceId?: string },
) {
	if (
		!runs.hasProject(projectId) ||
		(workspaceId && !runs.workspacePath(projectId, workspaceId))
	)
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "The project or workspace is unavailable on this host.",
		});
}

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
				terminalId: runLinks.shape.terminalId,
			}),
		)
		.mutation(({ ctx, input }) => {
			assertTarget(ctx.anvilRuns, input);
			const proposal = ctx.anvilRuns.propose(
				input.projectId,
				input.workspaceId,
				input.spec,
				links(input, ctx.terminalAgentStore).notify,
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
			return ctx.anvilRuns.launch(
				input.projectId,
				undefined,
				evaluationSpec(
					input,
					ctx.anvilRuns.pythonPath() ?? undefined,
					await tinyTextCheckpoint(ctx.anvilRuns, input.checkpointRunId),
				),
				{
					id: input.id,
					configuration: { recipe: "evaluation", model: input.model },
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
		limits: ctx.anvilRuns.limits(),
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
			runLinks.extend({
				id: z.uuid().optional(),
				projectId: z.string().min(1),
				spec: runSpecSchema,
				workspaceId: z.string().min(1).optional(),
			}),
		)
		.mutation(({ ctx, input }) => {
			const { id, projectId, workspaceId, spec, ...rest } = input;
			assertTarget(ctx.anvilRuns, input);
			return ctx.anvilRuns.launch(projectId, workspaceId, spec, {
				...links(rest, ctx.terminalAgentStore),
				id,
			});
		}),
	rerun: localRun
		.input(
			runLinks.extend({
				id: z.uuid(),
				seed: runSpecSchema.shape.seed,
				name: runSpecSchema.shape.name.optional(),
				exact: z.boolean().optional(),
			}),
		)
		.mutation(({ ctx, input }) => {
			const { id, seed, name, exact, ...rest } = input;
			return ctx.anvilRuns.rerun(id, {
				...links(rest, ctx.terminalAgentStore),
				seed,
				name,
				exact,
			});
		}),
	resume: localRun
		.input(
			runLinks.extend({
				id: z.uuid(),
				checkpoint: z.string().min(1).max(255).optional(),
				name: runSpecSchema.shape.name.optional(),
				maxMinutes: z.number().int().min(1).optional(),
			}),
		)
		.mutation(({ ctx, input }) => {
			const { id, checkpoint, name, maxMinutes, ...rest } = input;
			return ctx.anvilRuns.resume(id, {
				...links(rest, ctx.terminalAgentStore),
				checkpoint,
				name,
				maxMinutes,
			});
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
	limits: localRun.query(({ ctx }) => ctx.anvilRuns.limits()),
	setLimits: localRun
		.input(trainingLimitsSchema.partial())
		.mutation(({ ctx, input }) => ctx.anvilRuns.setLimits(input)),
	experiments: router({
		start: localRun
			.input(
				experimentInputSchema.extend({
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
				ctx.anvilRuns.experiments.list(input.projectId),
			),
		get: localRun
			.input(runId)
			.query(({ ctx, input }) => ctx.anvilRuns.experiments.get(input.id)),
		finish: localRun
			.input(runId.extend({ conclusion: note.min(1) }))
			.mutation(({ ctx, input }) =>
				ctx.anvilRuns.experiments.finish(input.id, input.conclusion),
			),
		stop: localRun
			.input(runId)
			.mutation(({ ctx, input }) => ctx.anvilRuns.experiments.stop(input.id)),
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
			return ctx.anvilRuns.launch(
				input.projectId,
				undefined,
				guidedRunSpec(input.run, ctx.anvilRuns.pythonPath() ?? undefined),
				{
					id: input.id,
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
