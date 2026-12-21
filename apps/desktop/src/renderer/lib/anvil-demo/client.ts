import { guidedRunSchema, guidedRunSpec, runSpecSchema } from "@anvil/core";
import type { AppRouter } from "@superset/host-service";
import { createTRPCClient, TRPCClientError } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import type { RunRecord } from "renderer/routes/_authenticated/_dashboard/training/types";
import {
	DEMO_MODELS,
	DEMO_PROJECTS,
	DEMO_WORKSPACE_ID,
	DEMO_WORKSPACE_NAME,
	demoRunId,
} from "./fixtures";
import { useAnvilDemoStore } from "./store";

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
			return demo.runs.map((run) => ({
				...run,
				metrics: run.artifacts.metrics,
			}));
		case "anvilRuns.get":
			return demo.runs.find(({ id }) => id === input.id) ?? null;
		case "anvilRuns.proposals":
			return [];
		case "anvilRuns.proposal":
			return null;
		case "anvilRuns.compute":
			return {
				python: "Python 3.12.8",
				interpreter: demo.python,
				freeDiskBytes: 682_000_000_000,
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
			return input.sort === "downloads"
				? sorted.toSorted((a, b) => b.downloads - a.downloads)
				: sorted;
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
			return downloads.map((id) => ({ id, status: "downloaded" }));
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
				text: String(input.model).startsWith("Qwen/")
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
