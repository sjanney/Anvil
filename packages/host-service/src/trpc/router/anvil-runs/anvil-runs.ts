import { isAbsolute } from "node:path";
import {
	experimentStartSchema,
	guidedRunSchema,
	guidedRunSpec,
	isDatasetFile,
	loraRunSchema,
	type RunConfiguration,
	type RunPlace,
	type RunSpec,
	runAlertSchema,
	runLabelsSchema,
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
	evaluationScoring,
	evaluationSpec,
	type ModelSource,
	playgroundInput,
} from "../../../runtime/anvil-runs/local-model";
import { assertLoraPackages } from "../../../runtime/anvil-runs/lora-packages";
import { streamAnswer } from "../../../runtime/anvil-runs/stream-answer";
import {
	testSetInput,
	testSetRef,
} from "../../../runtime/anvil-runs/test-sets";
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
	if (!result.ok) throwTrainingError(result.error.cause);
	return result;
});

function throwTrainingError(error: unknown) {
	if (error instanceof TrainingError)
		throw new TRPCError({ code: error.code, message: error.message });
}

const runId = z.object({ id: z.uuid() });
/** Terminal of the agent that asks, so Anvil does not report its own action to it. */
const byAgent = { terminalId: z.string().min(1).max(200).optional() };
const note = z.string().trim().max(4000);
const runLinks = z.object({
	/** An agent's run joins the active experiment of its workspace, unless this is "none". */
	experimentId: z.uuid().or(z.literal("none")).optional(),
	hypothesis: note.optional(),
	/** Terminal of the agent that Anvil wakes when the run ends. */
	terminalId: z.string().min(1).max(200).optional(),
});

function links(
	{ terminalId, experimentId, ...rest }: z.output<typeof runLinks>,
	store: TerminalAgentStore,
) {
	const agent = terminalId
		? store.getChatOrTerminalAgent(terminalId)
		: undefined;
	return {
		...rest,
		experimentId: experimentId === "none" ? undefined : experimentId,
		notify: agent?.endedAt === undefined ? agent : undefined,
	};
}

/** Links of a new run, which counts in the experiment that its agent works on. */
function newLinks(
	runs: AnvilRuns,
	input: z.output<typeof runLinks> & { workspaceId?: string },
	store: TerminalAgentStore,
) {
	const { terminalId, experimentId, hypothesis, workspaceId } = input;
	return links(
		{
			terminalId,
			hypothesis,
			experimentId:
				experimentId ??
				(terminalId && workspaceId
					? runs.experiments.activeIn(workspaceId)
					: undefined),
		},
		store,
	);
}

/** Tells an agent if it can end its turn and wait for a message. */
function withNotice<T extends object>(
	run: T,
	{ terminalId }: { terminalId?: string },
	{ notify }: { notify?: unknown },
) {
	return {
		...run,
		willNotify: Boolean(notify),
		notifyReason: notify
			? "Anvil sends you a message when this run ends. End your turn, and do not poll."
			: `${
					terminalId
						? "Anvil does not know an open agent session with this terminal."
						: "This command did not come from an agent session in Anvil."
				} No message will come. Wait with: anvil run wait <run id>`,
	};
}

/** A run with missing data fails after it waited in the queue, and uses up budget. */
function assertData(
	runs: AnvilRuns,
	target: { projectId: string; workspaceId?: string; place?: RunPlace },
	spec: RunSpec,
) {
	const remote = remotePlace(target.place);
	for (const path of spec.data ?? []) {
		const found = runs.findData(target.projectId, target.workspaceId, path);
		if (remote) {
			const problem = runs.places.dataProblem(remote, target, path);
			if (!problem) continue;
			throw new TRPCError({
				code: "PRECONDITION_FAILED",
				message: found
					? `${path} is outside the folder that Anvil copies to the machine. Copy ${found} into that folder, and use a path relative to it.`
					: `The data does not exist: ${path}. Give a path relative to the project.`,
			});
		}
		if (found === path) continue;
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: found
				? `${path} is not in this workspace, because Git ignores it. It is in the main project folder. Use the full path in the arguments and in data: ${found}`
				: `The data does not exist: ${path}. Give a path relative to the project, or a full path.`,
		});
	}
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

const sharedFolder = z.object({
	folder: z.string().min(1).max(4096),
	projectId: z.string().min(1),
});

/** The ID of the new run. A repeated request with the same ID starts nothing. */
const newRunId = z.uuid().optional();

/** Agent tools and CLI commands set it, so they can never spend money. */
const freeOnly = z.boolean().optional();

function withTimeLimit(spec: RunSpec, maxMinutes: number | undefined): RunSpec {
	return maxMinutes
		? { ...spec, limits: { ...spec.limits, maxMinutes } }
		: spec;
}

const guidedInput = runLinks.extend({
	projectId: z.string().min(1),
	workspaceId: z.string().min(1).optional(),
	run: guidedRunSchema,
	place: runPlaceSchema.optional(),
	maxMinutes: z.number().int().min(1).optional(),
});

function guidedConfiguration({
	run,
}: z.output<typeof guidedInput>): RunConfiguration {
	return run.recipe === "linear-regression"
		? { recipe: run.recipe }
		: { recipe: run.recipe, model: run.model, dataset: run.dataset };
}

/** Checks what a built-in recipe needs, and builds its spec. */
async function guidedSpec(
	runs: AnvilRuns,
	{ run, place, maxMinutes, ...target }: z.output<typeof guidedInput>,
) {
	assertTarget(runs, target);
	let interpreter = runs.pythonPath() ?? undefined;
	const remote = remotePlace(place);
	if (remote) {
		// The spec says python3, and each machine runs its own in its place.
		interpreter = undefined;
		// launch checks that the machine can do the run.
		const hasGpu =
			remote.kind === "provider" ||
			!!runs.places.machines.require(remote.machineId).lastCheck?.gpus.length;
		if (run.recipe === "lora" && hasGpu) run.gpuCount = 1;
	} else {
		if (run.recipe === "linear-regression" && !(await runs.compute()).python) {
			throw new TRPCError({
				code: "PRECONDITION_FAILED",
				message: "The built-in recipe requires Python 3.",
			});
		}
		if (run.recipe === "lora") {
			if (isDatasetFile(run.dataset)) {
				const { projectId, workspaceId } = target;
				const found = runs.findData(projectId, workspaceId, run.dataset);
				if (!found)
					throw new TRPCError({
						code: "PRECONDITION_FAILED",
						message: `The dataset file does not exist: ${run.dataset}. Give a path relative to the project, or a full path.`,
					});
				run.dataset = found;
			}
			await assertLoraPackages(interpreter);
			if ((await runs.compute()).gpus.length > 0) run.gpuCount = 1;
		}
	}
	const spec = guidedRunSpec(run, interpreter);
	if (remote) assertData(runs, { ...target, place }, spec);
	return withTimeLimit(spec, maxMinutes);
}

type PlaygroundInput = z.output<typeof playgroundInput>;

async function readySource(runs: AnvilRuns, input: PlaygroundInput) {
	if (runs.hasLocalActive())
		throw new TRPCError({
			code: "CONFLICT",
			message:
				"A training run is active on this host. Wait for it to finish before generating text.",
		});
	return await runs.modelSource(input);
}

async function ask(
	runs: AnvilRuns,
	input: PlaygroundInput,
	source: ModelSource,
	signal?: AbortSignal,
	onText?: (text: string) => void,
) {
	const answer = await runs.playground.generate(
		input,
		source,
		signal,
		runs.pythonPath() ?? undefined,
		onText,
	);
	if (!answer)
		throw new TRPCError({
			code: "CONFLICT",
			message: "Another generation is active.",
		});
	return answer;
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
				maxLength: loraRunSchema.shape.maxLength,
			}),
		)
		.query(({ ctx, input }) =>
			ctx.anvilRuns.checkDataset(
				input.projectId,
				input.workspaceId,
				input.dataset,
				input.maxLength,
			),
		),
	modelSize: localRun
		.input(z.object({ id: hubRepoId }))
		.query(async ({ input }) => ({ bytes: await readDownloadSize(input.id) })),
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
			const { projectId, workspaceId, spec, place } = input;
			assertTarget(ctx.anvilRuns, input);
			assertData(ctx.anvilRuns, input, spec);
			// The host looks up the price that the person will see.
			const priced = await ctx.anvilRuns.price(spec, { place });
			const linked = newLinks(ctx.anvilRuns, input, ctx.terminalAgentStore);
			await ctx.anvilRuns.assertMetricIsWritten(linked.experimentId);
			const proposal = ctx.anvilRuns.propose(
				projectId,
				workspaceId,
				priced.spec,
				{
					...linked,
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
		.mutation(async ({ ctx, input, signal }) =>
			ask(
				ctx.anvilRuns,
				input,
				await readySource(ctx.anvilRuns, input),
				signal,
			),
		),
	/** The same as `playground`, and gives the text while the model writes it. */
	playgroundStream: localRun
		.input(playgroundInput)
		.mutation(async ({ ctx, input }) => {
			const source = await readySource(ctx.anvilRuns, input);
			return streamAnswer(async (onText, signal) => {
				try {
					return await ask(ctx.anvilRuns, input, source, signal, onText);
				} catch (error) {
					// The stream runs after the middleware that does this for the others.
					throwTrainingError(error);
					throw error;
				}
			});
		}),
	testSets: router({
		list: localRun.query(({ ctx }) => ctx.anvilRuns.testSets.list()),
		get: localRun
			.input(z.object({ ref: testSetRef }))
			.query(({ ctx, input }) => ctx.anvilRuns.testSets.get(input.ref)),
		save: localRun
			.input(testSetInput)
			.mutation(({ ctx, input }) => ctx.anvilRuns.testSets.save(input)),
		remove: localRun
			.input(testSetInput.pick({ name: true }))
			.mutation(({ ctx, input }) => {
				if (!ctx.anvilRuns.testSets.remove(input.name))
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "There is no test set with this name.",
					});
				return { removed: true };
			}),
	}),
	evaluate: localRun
		.input(
			evaluationInput.extend({
				/** Without these, the test set gives them. */
				examples: evaluationInput.shape.examples.optional(),
				scoring: evaluationScoring.optional(),
				testSet: testSetRef.optional(),
				...runLinks.shape,
				id: z.uuid(),
				projectId: z.string().min(1),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			if (!ctx.anvilRuns.hasProject(input.projectId)) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "The project is unavailable on this host.",
				});
			}
			const saved = input.testSet
				? ctx.anvilRuns.testSets.get(input.testSet)
				: undefined;
			const examples = input.examples ?? saved?.examples;
			if (!examples || (input.examples && saved))
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Give examples or a test set, not both.",
				});
			const scoring = input.scoring ?? saved?.scoring ?? "exact";
			const maxTokens = input.maxTokens ?? saved?.maxTokens ?? undefined;
			// Scores with other settings do not compare with those of the test set.
			const testSet =
				saved &&
				saved.scoring === scoring &&
				(saved.maxTokens ?? undefined) === maxTokens
					? `${saved.name}@${saved.version}`
					: undefined;
			const linked = links(input, ctx.terminalAgentStore);
			if (!input.experimentId && input.checkpointRunId && testSet)
				linked.experimentId = ctx.anvilRuns.experiments.judgedBy(
					input.checkpointRunId,
					testSet,
				);
			const source = await ctx.anvilRuns.modelSource(input);
			const run = await ctx.anvilRuns.launch(
				input.projectId,
				undefined,
				evaluationSpec(
					{
						...input,
						examples,
						scoring,
						maxTokens,
					},
					source,
					ctx.anvilRuns.pythonPath() ?? undefined,
					await ctx.anvilRuns.evaluationGpuCount(source),
				),
				{
					...linked,
					id: input.id,
					startedBy: startedBy(input),
					configuration: {
						recipe: "evaluation",
						model: input.checkpoint
							? `${ctx.anvilRuns.find(input.checkpointRunId ?? "")?.spec.name} / ${input.checkpoint}`
							: input.model,
						testSet,
						scoredRunId: input.checkpointRunId,
					},
				},
			);
			return run && withNotice(run, input, linked);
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
	compute: localRun.query(async ({ ctx }) => ({
		interpreter: ctx.anvilRuns.pythonPath(),
		...(await ctx.anvilRuns.compute()),
		queue: ctx.anvilRuns.queue(),
		limits: ctx.anvilRuns.limits(),
	})),
	gpuHistory: localRun
		.input(z.object({ minutes: z.number().int().min(1).max(120) }))
		.query(({ ctx, input }) => ctx.anvilRuns.gpuHistory(input.minutes)),
	codeSpace: localRun.query(({ ctx }) => ctx.anvilRuns.codeSpace()),
	runSizes: localRun.query(async ({ ctx }) =>
		(await ctx.anvilRuns.runSizes()).map(({ id, bytes }) => ({ id, bytes })),
	),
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
		.input(
			z
				.object({
					limit: z.number().int().min(1).max(5000),
					/** Adds pinned runs that are older than the limit allows. */
					withPinned: z.boolean().optional(),
				})
				.optional(),
		)
		.query(({ ctx, input }) =>
			ctx.anvilRuns.listWithMetrics(input?.limit, input?.withPinned),
		),
	checkpoints: localRun.query(({ ctx }) => ctx.anvilRuns.openCheckpoints()),
	answers: localRun
		.input(runId)
		.query(({ ctx, input }) => ctx.anvilRuns.answers(input.id)),
	filesToSave: localRun
		.input(
			z.object({
				projectId: z.string().min(1),
				workspaceId: z.string().min(1).optional(),
			}),
		)
		.query(({ ctx, input }) =>
			ctx.anvilRuns.filesToSave(input.projectId, input.workspaceId),
		),
	savedFiles: localRun
		.input(runId)
		.query(({ ctx, input }) => ctx.anvilRuns.savedFiles(input.id)),
	codeDiff: localRun
		.input(runId.extend({ from: z.uuid() }))
		.query(({ ctx, input }) => ctx.anvilRuns.codeDiff(input.id, input.from)),
	createBranch: localRun
		.input(runId)
		.mutation(({ ctx, input }) => ctx.anvilRuns.createBranch(input.id)),
	resultFiles: localRun
		.input(runId)
		.query(({ ctx, input }) =>
			ctx.anvilRuns.exportResult(input.id, { write: false }),
		),
	exportResult: localRun
		.input(runId)
		.mutation(({ ctx, input }) =>
			ctx.anvilRuns.exportResult(input.id, { write: true }),
		),
	uploadPlan: localRun
		.input(runId)
		.query(({ ctx, input }) => ctx.anvilRuns.uploadPlan(input.id)),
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
			ctx.anvilRuns.uploadResult(id, target),
		),
	cancelUpload: localRun
		.input(runId)
		.mutation(({ ctx, input }) => ctx.anvilRuns.uploads.cancel(input.id)),
	/** Reads a folder that another person exported. Runs nothing. */
	openResult: localRun
		.input(sharedFolder)
		.query(({ ctx, input }) =>
			ctx.anvilRuns.openResult(input.folder, input.projectId),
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
			return ctx.anvilRuns.rerunResult(folder, projectId, digest, {
				...links(rest, ctx.terminalAgentStore),
				startedBy: startedBy(rest),
				newId,
			});
		}),
	remove: localRun
		.input(runId)
		.mutation(({ ctx, input }) => ctx.anvilRuns.remove(input.id)),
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
		const { path, metrics, ...progress } = await ctx.anvilRuns.progress(run.id);
		const checkpoints = progress.checkpoints.map(({ name }) => name);
		return { ...run, artifacts: { path, metrics, checkpoints }, progress };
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
		.mutation(async ({ ctx, input }) => {
			const { id, projectId, workspaceId, spec, place } = input;
			assertTarget(ctx.anvilRuns, input);
			assertData(ctx.anvilRuns, input, spec);
			const linked = newLinks(ctx.anvilRuns, input, ctx.terminalAgentStore);
			const run = await ctx.anvilRuns.launch(projectId, workspaceId, spec, {
				...linked,
				id,
				place,
				startedBy: startedBy(input),
			});
			return run && withNotice(run, input, linked);
		}),
	rerun: localRun
		.input(
			runLinks.extend({
				id: z.uuid(),
				seed: runSpecSchema.shape.seed,
				name: runSpecSchema.shape.name.optional(),
				exact: z.boolean().optional(),
				newId: newRunId,
				place: runPlaceSchema.optional(),
				freeOnly,
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const { id, seed, name, exact, newId, place, freeOnly, ...rest } = input;
			const linked = links(rest, ctx.terminalAgentStore);
			const { run, differences } = await ctx.anvilRuns.rerun(id, {
				...linked,
				newId,
				place,
				startedBy: startedBy(rest, freeOnly),
				seed,
				name,
				exact,
			});
			return { run: run && withNotice(run, rest, linked), differences };
		}),
	resume: localRun
		.input(
			runLinks.extend({
				id: z.uuid(),
				checkpoint: z.string().min(1).max(255).optional(),
				name: runSpecSchema.shape.name.optional(),
				maxMinutes: z.number().int().min(1).optional(),
				newId: newRunId,
				place: runPlaceSchema.optional(),
				freeOnly,
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const {
				id,
				checkpoint,
				name,
				maxMinutes,
				newId,
				place,
				freeOnly,
				...rest
			} = input;
			const linked = links(rest, ctx.terminalAgentStore);
			const run = await ctx.anvilRuns.resume(id, {
				...linked,
				newId,
				place,
				startedBy: startedBy(rest, freeOnly),
				checkpoint,
				name,
				maxMinutes,
			});
			return run && withNotice(run, rest, linked);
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
	label: localRun
		.input(runId.extend(runLabelsSchema.shape))
		.mutation(({ ctx, input: { id, ...labels } }) =>
			ctx.anvilRuns.label(id, labels),
		),
	limits: localRun.query(({ ctx }) => ctx.anvilRuns.limits()),
	setLimits: localRun
		.input(trainingLimitsSchema.partial())
		.mutation(({ ctx, input }) => ctx.anvilRuns.setLimits(input)),
	experiments: router({
		start: localRun
			.input(
				experimentStartSchema.extend({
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
				ctx.anvilRuns.experiments.list(input.projectId).map((experiment) => ({
					...experiment,
					/** Since when it needs the user: nothing runs and its agent stopped. */
					stalledAt:
						ctx.runtime.experimentWatch?.stalledAt(experiment.id) ?? null,
				})),
			),
		get: localRun
			.input(runId)
			.query(({ ctx, input }) => ctx.anvilRuns.experiments.get(input.id)),
		/** One page about the experiment, in Markdown. */
		report: localRun.input(runId).query(({ ctx, input }) =>
			ctx.anvilRuns.experimentReport(input.id, {
				stalledAt: ctx.runtime.experimentWatch?.stalledAt(input.id) ?? null,
				write: false,
			}),
		),
		/** Saves the report as report.md, and returns its path. */
		saveReport: localRun.input(runId).mutation(({ ctx, input }) =>
			ctx.anvilRuns.experimentReport(input.id, {
				stalledAt: ctx.runtime.experimentWatch?.stalledAt(input.id) ?? null,
				write: true,
			}),
		),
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
		.input(guidedInput.extend({ id: z.uuid().optional() }))
		.mutation(async ({ ctx, input }) => {
			const { id, projectId, workspaceId, place } = input;
			const spec = await guidedSpec(ctx.anvilRuns, input);
			const linked = newLinks(ctx.anvilRuns, input, ctx.terminalAgentStore);
			const run = await ctx.anvilRuns.launch(projectId, workspaceId, spec, {
				...linked,
				id,
				place,
				startedBy: startedBy(input),
				configuration: guidedConfiguration(input),
			});
			return run && withNotice(run, input, linked);
		}),
	proposeGuided: localRun
		.input(guidedInput)
		.mutation(async ({ ctx, input }) => {
			const { projectId, workspaceId, place } = input;
			const spec = await guidedSpec(ctx.anvilRuns, input);
			const priced = await ctx.anvilRuns.price(spec, { place });
			const linked = newLinks(ctx.anvilRuns, input, ctx.terminalAgentStore);
			await ctx.anvilRuns.assertMetricIsWritten(linked.experimentId);
			const proposal = ctx.anvilRuns.propose(
				projectId,
				workspaceId,
				priced.spec,
				{
					...linked,
					place,
					configuration: guidedConfiguration(input),
					usdPerHour: priced.usdPerHour,
				},
			);
			return { ...proposal, anvilProposalId: proposal.id };
		}),

	/** One message to the agent while the run still trains. */
	alert: localRun
		.input(runId.extend({ alert: runAlertSchema, ...byAgent }))
		.mutation(async ({ ctx, input: { id, alert, terminalId } }) => {
			const { notify } = links({ terminalId }, ctx.terminalAgentStore);
			if (!notify || !ctx.runtime.runAlerts)
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message:
						"This did not come from an open agent session in Anvil, so no message can be sent. Read the run with: anvil run get <run id>",
				});
			await ctx.runtime.runAlerts.set(id, notify, alert);
			return {
				id,
				alert,
				message:
					"Anvil sends you one message at the first condition that is met, and another when the run ends. End your turn, and do not poll.",
			};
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
