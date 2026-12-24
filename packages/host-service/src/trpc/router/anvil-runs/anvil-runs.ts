import { isAbsolute } from "node:path";
import {
	experimentInputSchema,
	guidedRunSchema,
	guidedRunSpec,
	type RunSpec,
	runPlaceSchema,
	runSpecSchema,
	trainingLimitsSchema,
} from "@anvil/core";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { remotePlace } from "../../../runtime/anvil-places/places";
import type { AnvilRuns } from "../../../runtime/anvil-runs/anvil-runs";
import {
	hubRepoId,
	hubSearchInput,
	previewDataset,
	readDownloadSize,
	readHubModel,
	searchHub,
} from "../../../runtime/anvil-runs/hugging-face";
import {
	evaluationInput,
	evaluationSpec,
	playgroundInput,
} from "../../../runtime/anvil-runs/local-model";
import { assertLoraPackages } from "../../../runtime/anvil-runs/lora-packages";
import { TrainingError } from "../../../runtime/anvil-runs/training-error";
import type { TerminalAgentStore } from "../../../terminal-agents/store";
import { machineOnlyProcedure, router } from "../../index";

export const localRun = machineOnlyProcedure.use(async ({ ctx, next }) => {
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
/** Terminal of the agent that asks, so Anvil does not report its own action to it. */
const byAgent = { terminalId: z.string().min(1).max(200).optional() };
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

/** A request with a terminal comes from the agent in it. */
function startedBy({ terminalId }: { terminalId?: string }, freeOnly = false) {
	return terminalId || freeOnly ? ("agent" as const) : ("user" as const);
}

/** Agent tools and CLI commands set it, so they can never spend money. */
const freeOnly = z.boolean().optional();

function withTimeLimit(spec: RunSpec, maxMinutes: number | undefined): RunSpec {
	return maxMinutes
		? { ...spec, limits: { ...spec.limits, maxMinutes } }
		: spec;
}

export const anvilRunsRouter = router({
	models: localRun
		.input(hubSearchInput)
		.query(({ input }) => searchHub("models", input)),
	model: localRun
		.input(z.object({ id: hubRepoId }))
		.query(({ input }) => readHubModel(input.id)),
	datasets: localRun
		.input(hubSearchInput)
		.query(({ input }) => searchHub("datasets", input)),
	datasetPreview: localRun
		.input(z.object({ id: hubRepoId }))
		.query(({ input }) => previewDataset(input.id)),
	modelSize: localRun
		.input(z.object({ id: hubRepoId }))
		.query(async ({ input }) => ({ bytes: await readDownloadSize(input.id) })),
	removeModel: localRun
		.input(z.object({ id: hubRepoId }))
		.mutation(async ({ ctx, input }) => {
			if (!(await ctx.anvilRuns.modelDownloads.remove(input.id)))
				throw new TRPCError({
					code: "CONFLICT",
					message: "This model is downloading. Cancel the download first.",
				});
			return ctx.anvilRuns.modelDownloads.list();
		}),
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
			runLinks.extend({
				projectId: z.string().min(1),
				workspaceId: z.string().min(1).optional(),
				spec: runSpecSchema,
				place: runPlaceSchema.optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const { projectId, workspaceId, spec, place, ...rest } = input;
			assertTarget(ctx.anvilRuns, input);
			// The host looks up the price that the person will see.
			const priced = await ctx.anvilRuns.price(spec, { place });
			const proposal = ctx.anvilRuns.propose(
				projectId,
				workspaceId,
				priced.spec,
				{
					...links(rest, ctx.terminalAgentStore),
					place,
					usdPerHour: priced.usdPerHour,
				},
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
			if (ctx.anvilRuns.hasLocalActive()) {
				throw new TRPCError({
					code: "CONFLICT",
					message:
						"A training run is active on this host. Wait for it to finish before generating text.",
				});
			}
			const result = await ctx.anvilRuns.playground.generate(
				input,
				await ctx.anvilRuns.modelSource(input),
				signal,
				ctx.anvilRuns.pythonPath() ?? undefined,
			);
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
					await ctx.anvilRuns.modelSource(input),
					ctx.anvilRuns.pythonPath() ?? undefined,
				),
				{
					id: input.id,
					configuration: {
						recipe: "evaluation",
						model: input.checkpoint
							? `${ctx.anvilRuns.find(input.checkpointRunId ?? "")?.spec.name} / ${input.checkpoint}`
							: input.model,
					},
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
	gpuHistory: localRun
		.input(z.object({ minutes: z.number().int().min(1).max(120) }))
		.query(({ ctx, input }) => ctx.anvilRuns.gpuHistory(input.minutes)),
	storage: localRun.query(async ({ ctx }) => {
		const [runs, models] = await Promise.all([
			ctx.anvilRuns.storage(),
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
	list: localRun
		.input(z.object({ limit: z.number().int().min(1).max(5000) }).optional())
		.query(({ ctx, input }) => ctx.anvilRuns.listWithMetrics(input?.limit)),
	checkpoints: localRun.query(({ ctx }) => ctx.anvilRuns.openCheckpoints()),
	answers: localRun
		.input(runId)
		.query(({ ctx, input }) => ctx.anvilRuns.answers(input.id)),
	codeDiff: localRun
		.input(runId.extend({ from: z.uuid() }))
		.query(({ ctx, input }) => ctx.anvilRuns.codeDiff(input.id, input.from)),
	remove: localRun
		.input(runId)
		.mutation(({ ctx, input }) => ctx.anvilRuns.remove(input.id)),
	removeCheckpoint: localRun
		.input(runId.extend({ name: z.string().min(1).max(255) }))
		.mutation(({ ctx, input }) =>
			ctx.anvilRuns.removeCheckpoint(input.id, input.name),
		),
	keepCheckpoint: localRun
		.input(
			runId.extend({ name: z.string().min(1).max(255), keep: z.boolean() }),
		)
		.mutation(({ ctx, input }) =>
			ctx.anvilRuns.keepCheckpoint(input.id, input.name, input.keep),
		),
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
				place: runPlaceSchema.optional(),
			}),
		)
		.mutation(({ ctx, input }) => {
			const { id, projectId, workspaceId, spec, place, ...rest } = input;
			assertTarget(ctx.anvilRuns, input);
			return ctx.anvilRuns.launch(projectId, workspaceId, spec, {
				...links(rest, ctx.terminalAgentStore),
				id,
				place,
				startedBy: startedBy(rest),
			});
		}),
	rerun: localRun
		.input(
			runLinks.extend({
				id: z.uuid(),
				seed: runSpecSchema.shape.seed,
				name: runSpecSchema.shape.name.optional(),
				exact: z.boolean().optional(),
				place: runPlaceSchema.optional(),
				freeOnly,
			}),
		)
		.mutation(({ ctx, input }) => {
			const { id, seed, name, exact, place, freeOnly, ...rest } = input;
			return ctx.anvilRuns.rerun(id, {
				...links(rest, ctx.terminalAgentStore),
				place,
				startedBy: startedBy(rest, freeOnly),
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
				place: runPlaceSchema.optional(),
				freeOnly,
			}),
		)
		.mutation(({ ctx, input }) => {
			const { id, checkpoint, name, maxMinutes, place, freeOnly, ...rest } =
				input;
			return ctx.anvilRuns.resume(id, {
				...links(rest, ctx.terminalAgentStore),
				place,
				startedBy: startedBy(rest, freeOnly),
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
		setBaseline: localRun
			.input(runId.extend({ runId: z.uuid() }))
			.mutation(({ ctx, input }) =>
				ctx.anvilRuns.experiments.setBaseline(input.id, input.runId),
			),
		finish: localRun
			.input(runId.extend({ conclusion: note.min(1), ...byAgent }))
			.mutation(({ ctx, input }) =>
				ctx.anvilRuns.experiments.finish(
					input.id,
					input.conclusion,
					input.terminalId,
				),
			),
		stop: localRun
			.input(runId.extend(byAgent))
			.mutation(({ ctx, input }) =>
				ctx.anvilRuns.experiments.stop(input.id, input.terminalId),
			),
	}),
	launchGuided: localRun
		.input(
			runLinks.extend({
				id: z.uuid().optional(),
				projectId: z.string().min(1),
				workspaceId: z.string().min(1).optional(),
				run: guidedRunSchema,
				place: runPlaceSchema.optional(),
				maxMinutes: z.number().int().min(1).optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const {
				id,
				projectId,
				workspaceId,
				run: _,
				place,
				maxMinutes,
				...rest
			} = input;
			assertTarget(ctx.anvilRuns, input);
			let interpreter = ctx.anvilRuns.pythonPath() ?? undefined;
			const remote = remotePlace(place);
			if (remote) {
				// The spec says python3, and each machine runs its own in its place.
				interpreter = undefined;
				// launch checks that the machine can do the run.
				const hasGpu =
					remote.kind === "provider" ||
					!!ctx.anvilRuns.places.machines.require(remote.machineId).lastCheck
						?.gpus.length;
				if (input.run.recipe === "lora" && hasGpu) input.run.gpuCount = 1;
			} else {
				if (
					input.run.recipe === "linear-regression" &&
					!(await ctx.anvilRuns.compute()).python
				) {
					throw new TRPCError({
						code: "PRECONDITION_FAILED",
						message: "The built-in recipe requires Python 3.",
					});
				}
				if (input.run.recipe === "lora") {
					await assertLoraPackages(interpreter);
					if ((await ctx.anvilRuns.compute()).gpus.length > 0)
						input.run.gpuCount = 1;
				}
			}
			return ctx.anvilRuns.launch(
				projectId,
				workspaceId,
				withTimeLimit(guidedRunSpec(input.run, interpreter), maxMinutes),
				{
					...links(rest, ctx.terminalAgentStore),
					id,
					place,
					startedBy: startedBy(rest),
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

	cancel: localRun.input(runId.extend(byAgent)).mutation(({ ctx, input }) => {
		const run = ctx.anvilRuns.cancel(input.id, input.terminalId);
		if (!run)
			throw new TRPCError({
				code: "NOT_FOUND",
				message: "Training run not found.",
			});
		return run;
	}),
});
