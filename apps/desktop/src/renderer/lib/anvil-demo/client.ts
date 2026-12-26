import {
	experimentStartSchema,
	guidedRunSchema,
	guidedRunSpec,
	runLabelsSchema,
	runPlaceSchema,
	runSpecSchema,
	trainingLimitsSchema,
} from "@anvil/core";
import type { AppRouter } from "@superset/host-service";
import { createTRPCClient, TRPCClientError } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import type {
	RunRecord,
	TrainingRunRow,
} from "renderer/routes/_authenticated/_dashboard/training/types";
import {
	DEMO_ANSWERS,
	DEMO_CODE_PATCH,
	DEMO_MODELS,
	DEMO_PROJECTS,
	DEMO_WORKSPACE_ID,
	DEMO_WORKSPACE_NAME,
	type DemoExperiment,
	demoGpuHistory,
	demoGpuReading,
	demoRunId,
	makeDemoExperiment,
} from "./fixtures";
import { DEMO_BASETEN_GPUS, DEMO_GPUS, respondToPlaces } from "./places";
import { writeDemoAnswer } from "./playground";
import { type DemoData, useAnvilDemoStore } from "./store";
import { respondToTeams } from "./teams";
import { respondToTestSets } from "./test-sets";

/** Only what the list of a real host has, so the demo cannot hide a missing field. */
function demoRunRow({
	artifacts,
	provenance,
	progress: _progress,
	logTail: _logTail,
	logTruncated: _logTruncated,
	hypothesis: _hypothesis,
	conclusion: _conclusion,
	...row
}: RunRecord): TrainingRunRow {
	return {
		...row,
		metrics: artifacts.metrics,
		hasSavedCode: !!provenance?.snapshot,
	};
}

const demoPrice = (input: unknown) => {
	const place = runPlaceSchema.optional().parse(input);
	return place?.kind === "provider"
		? ((place.provider === "baseten" ? DEMO_BASETEN_GPUS : DEMO_GPUS).find(
				({ gpuType }) => gpuType === place.gpuType,
			)?.usdPerHour ?? null)
		: null;
};

function demoApprovedRun(
	runs: RunRecord[],
	{ id, projectId, spec, place, usdPerHour }: DemoData["proposals"][number],
): RunRecord {
	const template = runs.find((run) => run.id === demoRunId("rank-16"));
	if (!template) throw new Error("Demo run template is unavailable.");
	const now = Date.now();
	return {
		...template,
		id,
		projectId,
		spec,
		place,
		usdPerHour,
		startedBy: "agent",
		status: "queued",
		createdAt: now,
		startedAt: null,
		finishedAt: null,
		experimentId: null,
		progress: { samples: [], checkpoints: [] },
		artifacts: { ...template.artifacts, metrics: null, checkpoints: [] },
	};
}

/** A copy of a run that waits to start, as Run again and Resume give. */
function demoRelaunch(run: RunRecord, spec: RunRecord["spec"]): RunRecord {
	return {
		...run,
		id: crypto.randomUUID(),
		spec,
		status: "queued",
		startedBy: "user",
		createdAt: Date.now(),
		startedAt: null,
		finishedAt: null,
		exitCode: null,
		logTail: "",
		progress: { samples: [], checkpoints: [] },
		artifacts: { ...run.artifacts, metrics: null, checkpoints: [] },
	};
}

const demoExperiments = (demo: DemoData): DemoExperiment[] =>
	[...demo.experiments, makeDemoExperiment(demo.runs, demo.now)].map(
		(experiment) =>
			demo.stoppedExperiments.includes(experiment.id)
				? { ...experiment, status: "stopped" }
				: experiment,
	);

function respond(path: string, input: Record<string, unknown>) {
	const { demo, update } = useAnvilDemoStore.getState();
	if (!demo) throw new Error("Demo data is unavailable.");
	const active = demo.runs.filter(
		({ status }) => status === "running" || status === "canceling",
	);
	switch (path) {
		case "workspace.get":
			return {
				id: DEMO_WORKSPACE_ID,
				name: DEMO_WORKSPACE_NAME,
				projectId: null,
				worktreePath: "",
			};
		case "project.list":
			return [...DEMO_PROJECTS].map(([id, name]) => ({ id, name }));
		case "anvilRuns.filesToSave":
		case "anvilRuns.savedFiles":
			return { files: [], total: 0, totalBytes: 0, committed: 0 };
		case "anvilRuns.list":
			return demo.runs.map(demoRunRow);
		case "anvilRuns.get":
			return demo.runs.find(({ id }) => id === input.id) ?? null;
		case "anvilRuns.note": {
			const { id, ...notes } = input;
			update((state) => ({
				...state,
				runs: state.runs.map((run) =>
					run.id === id ? { ...run, ...notes } : run,
				),
			}));
			return demo.runs.find((run) => run.id === id) ?? null;
		}
		case "anvilRuns.label": {
			const { name, tags, pinned, archived } = runLabelsSchema.parse(input);
			update((state) => ({
				...state,
				runs: state.runs.map((run) =>
					run.id === input.id
						? {
								...run,
								spec: { ...run.spec, name: name ?? run.spec.name },
								tags: tags ?? run.tags,
								pinnedAt: pinned === undefined ? run.pinnedAt : +pinned,
								archivedAt: archived === undefined ? run.archivedAt : +archived,
							}
						: run,
				),
			}));
			return null;
		}
		case "anvilRuns.proposals":
			return demo.proposals.filter(({ status }) => status === "pending");
		case "anvilRuns.proposal":
			return demo.proposals.find(({ id }) => id === input.id) ?? null;
		case "anvilRuns.resolveProposal": {
			const found = demo.proposals.find(({ id }) => id === input.id);
			if (!found) throw new Error("The run plan is not there.");
			const resolved = {
				...found,
				status: input.approve ? ("approved" as const) : ("declined" as const),
			};
			update((state) => ({
				...state,
				proposals: [resolved],
				runs: input.approve
					? [demoApprovedRun(state.runs, resolved), ...state.runs]
					: state.runs,
			}));
			return resolved;
		}
		case "anvilRuns.trainingSetup":
			return { state: "idle", problem: null, detail: null, isReady: true };
		case "anvilRuns.datasetCheck":
			return {
				state: "checked",
				rows: 1200,
				usable: 1200,
				limited: false,
				problems: [],
				labels: [],
			};
		case "anvilRuns.compute":
			return {
				python: "Python 3.12.8",
				interpreter: demo.python,
				freeDiskBytes: 682_000_000_000,
				processor: { name: "AMD Ryzen 9 7950X", cores: 32 },
				appleGpu: null,
				memoryBytes: 128 * 1024 ** 3,
				limits: demo.limits,
				gpus: [
					{
						id: 0,
						name: "NVIDIA RTX 4090",
						memoryMiB: 24564,
						...demoGpuReading(0, Date.now()),
						temperatureC: 51,
						powerW: 181,
						powerLimitW: 450,
					},
					{
						id: 1,
						name: "NVIDIA RTX 4090",
						memoryMiB: 24564,
						...demoGpuReading(1, Date.now()),
						temperatureC: 71,
						powerW: 377,
						powerLimitW: 450,
					},
				],
				queue: {
					active: active.length,
					queued: demo.runs.filter(({ status }) => status === "queued").length,
					waiting: demo.runs
						.filter(({ status }) => status === "queued")
						.map(({ id }) => ({ id, reason: "run", neededBytes: null })),
				},
			};
		case "anvilRuns.gpuHistory":
			return demoGpuHistory(Number(input.minutes), Date.now());
		case "anvilRuns.setTrainingPython": {
			const interpreter =
				typeof input.interpreter === "string" ? input.interpreter : null;
			update((state) => ({ ...state, python: interpreter }));
			return { interpreter };
		}
		case "anvilRuns.models": {
			const search = String(input.query ?? "").toLowerCase();
			const sorted = DEMO_MODELS.filter(
				({ id, task, parameters }) =>
					id.toLowerCase().includes(search) &&
					(!input.task || task === input.task) &&
					(!input.author || id.startsWith(`${input.author}/`)) &&
					parameters <= Number(input.maxParameters ?? Infinity),
			);
			const { sort } = input;
			return sort === "downloads" || sort === "likes"
				? sorted.toSorted((a, b) => b[sort] - a[sort])
				: sorted;
		}
		case "anvilRuns.model": {
			const model = DEMO_MODELS.find(({ id }) => id === input.id);
			if (!model) throw new Error("Hugging Face has no such model.");
			return model;
		}
		case "anvilRuns.datasets":
			return [
				{
					id: "roneneldan/TinyStories",
					task: null,
					downloads: 42000,
					likes: 940,
					gated: false,
				},
				{
					id: "anvil-examples/support-qa",
					task: null,
					downloads: 3900,
					likes: 84,
					gated: false,
				},
			].filter(({ id }) =>
				id.toLowerCase().includes(String(input.query ?? "").toLowerCase()),
			);
		case "anvilRuns.downloadModel":
		case "anvilRuns.cancelModelDownload":
		case "anvilRuns.modelDownloads": {
			const downloads =
				path === "anvilRuns.downloadModel"
					? [...new Set([...demo.downloads, String(input.id)])]
					: demo.downloads;
			if (downloads !== demo.downloads)
				update((state) => ({ ...state, downloads }));
			return downloads.map((id) => {
				const model = DEMO_MODELS.find((entry) => entry.id === id);
				return {
					id,
					status: "downloaded",
					sizeBytes: (model?.parameters ?? 0) * 2,
					textGeneration: model?.task !== "feature-extraction",
				};
			});
		}
		case "anvilRuns.modelSize":
			return {
				bytes:
					(DEMO_MODELS.find(({ id }) => id === input.id)?.parameters ?? 0) * 2,
			};
		case "anvilRuns.removeModel":
			update((state) => ({
				...state,
				downloads: state.downloads.filter((id) => id !== input.id),
			}));
			return respond("anvilRuns.modelDownloads", {});
		case "anvilRuns.datasetPreview":
			return {
				config: "default",
				split: "train",
				columns: ["prompt", "completion"],
				rows: DEMO_ANSWERS.map(({ prompt, expected }) => [prompt, expected]),
				format: "pairs",
				totalRows: 2400,
			};
		case "anvilRuns.setLimits": {
			const limits = {
				...demo.limits,
				...trainingLimitsSchema.partial().parse(input),
			};
			update((state) => ({ ...state, limits }));
			return limits;
		}
		case "anvilRuns.codeSpace":
			return {
				workspacesBytes: 3_140_000_000,
				workspaces: [
					{ id: "demo-rank", name: "lora-rank-sweep", bytes: 2_210_000_000 },
					{ id: "demo-eval", name: "eval-harness", bytes: 930_000_000 },
				],
				savedCodeBytes: 4_300_000,
			};
		case "anvilRuns.runSizes":
			return demo.runs.map(({ id, artifacts }) => ({
				id,
				bytes: artifacts.checkpoints.length * 132_000_000,
			}));
		case "anvilRuns.storage": {
			const runs = demo.runs
				.filter(({ artifacts }) => artifacts.checkpoints.length > 0)
				.map(({ id, spec }) => ({
					id,
					name: spec.name,
					seed: spec.seed ?? null,
					bytes: 132_000_000,
				}));
			return {
				freeBytes: 682_000_000_000,
				runsBytes: runs.reduce((sum, { bytes }) => sum + bytes, 0),
				modelsBytes: DEMO_MODELS.filter(({ id }) =>
					demo.downloads.includes(id),
				).reduce((sum, { parameters }) => sum + parameters * 2, 0),
				runs,
			};
		}
		case "anvilRuns.checkpoints":
			return demo.runs.flatMap((run) =>
				(run.progress?.checkpoints ?? [])
					.filter(({ format }) => format !== null)
					.map((checkpoint) => ({
						...checkpoint,
						runId: run.id,
						runName: run.spec.name,
						projectId: run.projectId,
					})),
			);
		case "anvilRuns.oldCheckpoints":
			return { runs: 3, checkpoints: 9, bytes: 396e6 };
		case "anvilRuns.removeOldCheckpoints":
			return { runs: 0, checkpoints: 0, bytes: 0 };
		case "anvilRuns.answers":
			return DEMO_ANSWERS;
		case "anvilRuns.codeDiff": {
			const [before, after] = [input.from, input.id].map(
				(id) => demo.runs.find((run) => run.id === id)?.provenance,
			);
			return {
				patch: before?.snapshot === after?.snapshot ? "" : DEMO_CODE_PATCH,
				baseline: before,
			};
		}
		case "anvilRuns.resultFiles":
		case "anvilRuns.exportResult":
			return {
				path: "",
				files: [{ path: "README.md", bytes: 1840 }],
				leftOut: [],
				hasCode: false,
			};
		case "anvilRuns.uploadState":
			return null;
		case "anvilRuns.uploadPlan":
			return {
				account: { problem: "signed-out" },
				files: [],
				leftOut: [],
				checkpoints: [],
			};
		case "anvilRuns.openResult":
		case "anvilRuns.rerunResult":
			throw new Error("The demo cannot open a folder.");
		case "anvilRuns.experiments.report":
		case "anvilRuns.experiments.saveReport":
			return { markdown: "", path: null };
		case "anvilRuns.createBranch":
			return { branch: "anvil/demo", commit: "", leftOut: [] };
		case "anvilRuns.remove":
			update((state) => ({
				...state,
				runs: state.runs.filter(({ id }) => id !== input.id),
			}));
			return null;
		case "anvilRuns.keepCheckpoint":
			return null;
		case "anvilRuns.removeCheckpoint":
			update((state) => ({
				...state,
				runs: state.runs.map((run) =>
					run.id !== input.id
						? run
						: {
								...run,
								progress: run.progress && {
									...run.progress,
									checkpoints: run.progress.checkpoints.filter(
										({ name }) => name !== input.name,
									),
								},
								artifacts: {
									...run.artifacts,
									checkpoints: run.artifacts.checkpoints.filter(
										(name) => name !== input.name,
									),
								},
							},
				),
			}));
			return null;
		case "anvilRuns.experiments.list":
			return demoExperiments(demo);
		case "anvilRuns.experiments.get":
			return demoExperiments(demo).find(({ id }) => id === input.id) ?? null;
		case "anvilRuns.experiments.start": {
			const { testSet, ...given } = experimentStartSchema.parse(input);
			const judge = demo.testSets.find(({ name }) => name === testSet);
			const goal = {
				...given,
				metric: judge
					? `${judge.scoring}_match`
					: (given.metric ?? "validation_loss"),
				direction: judge ? ("max" as const) : (given.direction ?? "min"),
				testSet: judge ? `${judge.name}@${judge.version}` : null,
			};
			const now = Date.now();
			const experiment: DemoExperiment = {
				...makeDemoExperiment([], now),
				...goal,
				id: crypto.randomUUID(),
				projectId: String(input.projectId),
				target: goal.target ?? null,
				createdAt: now,
				budget: {
					runsLeft: goal.maxRuns,
					msLeft: goal.maxMinutes * 60_000,
					active: true,
				},
				results: {
					candidates: [],
					baseline: null,
					best: null,
					verdict: null,
					targetMet: false,
				},
			};
			update((state) => ({
				...state,
				experiments: [experiment, ...state.experiments],
			}));
			return experiment;
		}
		case "anvilRuns.experiments.stop":
			update((state) => ({
				...state,
				stoppedExperiments: [...state.stoppedExperiments, String(input.id)],
			}));
			return null;
		case "anvilRuns.rerun":
		case "anvilRuns.resume": {
			const source = demo.runs.find(({ id }) => id === input.id);
			if (!source) throw new Error("Demo run is unavailable.");
			const checkpoint =
				input.checkpoint ?? source.artifacts.checkpoints.at(-1) ?? "latest";
			const run = demoRelaunch(source, {
				...source.spec,
				seed: typeof input.seed === "number" ? input.seed : source.spec.seed,
				resume:
					path === "anvilRuns.resume"
						? { runId: source.id, checkpoint: String(checkpoint) }
						: undefined,
			});
			update((state) => ({
				...state,
				runs: [run, ...state.runs].slice(0, 40),
			}));
			return path === "anvilRuns.resume" ? run : { run };
		}
		case "anvilRuns.cancel": {
			const run = demo.runs.find(({ id }) => id === input.id);
			if (!run || (run.status !== "running" && run.status !== "queued"))
				return run;
			const canceled = {
				...run,
				status: "canceled" as const,
				finishedAt: Date.now(),
			};
			update((state) => ({
				...state,
				runs: state.runs.map((entry) =>
					entry.id === run.id ? canceled : entry,
				),
			}));
			return canceled;
		}
		case "anvilRuns.launch":
		case "anvilRuns.launchGuided":
		case "anvilRuns.evaluate": {
			const isEval = path === "anvilRuns.evaluate";
			const template = demo.runs.find(
				({ id }) => id === demoRunId(isEval ? "adapter-eval" : "rank-16"),
			);
			if (!template) throw new Error("Demo run template is unavailable.");
			const spec = isEval
				? { ...template.spec, name: String(input.name), args: ["evaluate.py"] }
				: path === "anvilRuns.launchGuided"
					? guidedRunSpec(
							guidedRunSchema.parse(input.run),
							demo.python ?? undefined,
						)
					: runSpecSchema.parse(input.spec);
			const now = Date.now();
			const run: RunRecord = {
				...template,
				id: String(input.id),
				projectId: String(input.projectId),
				spec,
				createdAt: now - 4000,
				startedAt: now - 3500,
				finishedAt: now,
				configuration: {
					recipe: isEval ? "evaluation" : "project-script",
					model: typeof input.model === "string" ? input.model : undefined,
					testSet:
						typeof input.testSet === "string" ? input.testSet : undefined,
				},
				place: runPlaceSchema.optional().parse(input.place) ?? null,
				startedBy: "user",
				usdPerHour: demoPrice(input.place),
			};
			update((state) => ({
				...state,
				runs: [run, ...state.runs].slice(0, 40),
			}));
			return run;
		}
		case "anvilRuns.playgroundStream":
			return writeDemoAnswer(input.checkpointRunId !== undefined);
		case "anvilTeams.list":
		case "anvilTeams.continueTask":
		case "anvilTeams.get":
		case "anvilTeams.stop":
		case "anvilTeams.stopTask":
			return respondToTeams(path, input, demo, update);
		default:
			if (path.startsWith("anvilRuns.testSets."))
				return respondToTestSets(path, input, demo, update);
			if (path.startsWith("anvilPlaces."))
				return respondToPlaces(path, input, demo, update);
			throw new Error(`Unsupported demo operation: ${path}`);
	}
}

export const anvilDemoClient = createTRPCClient<AppRouter>({
	links: [
		() =>
			({ op }) =>
				observable((observer) => {
					try {
						const input = (op.input ?? {}) as Record<string, unknown>;
						observer.next({ result: { data: respond(op.path, input) } });
						observer.complete();
					} catch (error) {
						observer.error(
							TRPCClientError.from(
								error instanceof Error ? error : new Error(String(error)),
							),
						);
					}
				}),
	],
});
