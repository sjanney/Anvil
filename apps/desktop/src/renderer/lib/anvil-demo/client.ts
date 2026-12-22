import {
	guidedRunSchema,
	guidedRunSpec,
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
	DEMO_BASE_ANSWERS,
	DEMO_CODE_PATCH,
	DEMO_DATASET,
	DEMO_MODELS,
	DEMO_PROJECTS,
	DEMO_WORKSPACE_ID,
	DEMO_WORKSPACE_NAME,
	demoRunId,
	makeDemoExperiment,
} from "./fixtures";
import { useAnvilDemoStore } from "./store";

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
		case "anvilRuns.proposals":
			return [];
		case "anvilRuns.proposal":
			return null;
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
						usedMiB: 10854,
						utilization: 34,
					},
					{
						id: 1,
						name: "NVIDIA RTX 4090",
						memoryMiB: 24564,
						usedMiB: 18332,
						utilization: 87,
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
		case "anvilRuns.answers":
			return input.id === demoRunId("base-eval")
				? DEMO_BASE_ANSWERS
				: DEMO_ANSWERS;
		case "anvilRuns.datasetFile": {
			const query = String(input.search ?? "").toLowerCase();
			const rows = DEMO_DATASET.rows.filter(
				({ tokens, issues, turns }) =>
					(!input.filter ||
						(input.filter === "long"
							? tokens > Number(input.maxTokens)
							: issues.some((issue) => issue === input.filter))) &&
					turns.some(({ content }) => content.toLowerCase().includes(query)),
			);
			const offset = Number(input.offset ?? 0);
			return {
				...DEMO_DATASET,
				matched: rows.length,
				rows: rows.slice(offset, offset + Number(input.limit)),
			};
		}
		case "anvilRuns.rerun": {
			const base = demo.runs.find(({ id }) => id === input.id);
			if (!base) throw new Error("The run is unavailable.");
			const run: RunRecord = {
				...base,
				id: String(input.newId ?? crypto.randomUUID()),
				spec: runSpecSchema.parse({
					...base.spec,
					seed: input.seed,
					name: input.name ?? base.spec.name,
					args: input.args ?? base.spec.args,
				}),
				createdAt: Date.now(),
			};
			update((state) => ({
				...state,
				runs: [run, ...state.runs].slice(0, 40),
			}));
			return { run, differences: { code: false, packages: [], data: [] } };
		}
		case "anvilRuns.codeDiff": {
			const [before, after] = [input.from, input.id].map(
				(id) => demo.runs.find((run) => run.id === id)?.provenance,
			);
			return {
				patch: before?.snapshot === after?.snapshot ? "" : DEMO_CODE_PATCH,
				baseline: before,
			};
		}
		case "anvilRuns.remove":
			update((state) => ({
				...state,
				runs: state.runs.filter(({ id }) => id !== input.id),
			}));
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
			return [makeDemoExperiment(demo.runs, demo.now)];
		case "anvilRuns.experiments.get":
			return makeDemoExperiment(demo.runs, demo.now);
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
				},
			};
			update((state) => ({
				...state,
				runs: [run, ...state.runs].slice(0, 40),
			}));
			return run;
		}
		case "anvilRuns.playground":
			return {
				text: input.checkpointRunId
					? "The benchmark holds prompts, output length, and concurrency fixed. After a warm-up, record p50 and p95 latency alongside tokens per second and peak VRAM."
					: "Warm up the model, use an identical prompt set, and record median and 95th-percentile latency. Check output quality before interpreting a speedup.",
			};
		default:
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
