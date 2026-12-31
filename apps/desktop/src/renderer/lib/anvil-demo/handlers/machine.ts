import { GIB, isActiveRun, trainingLimitsSchema } from "@anvil/core";
import { DEMO_MODELS, demoGpuHistory, demoGpuReading } from "../fixtures";
import type { RunHandlers } from "./handler";

const CHECKPOINT_BYTES = 132_000_000;
const FREE_BYTES = 682_000_000_000;

const gpu = (id: number, temperatureC: number, powerW: number) => ({
	id,
	name: "NVIDIA RTX 4090",
	memoryMiB: 24564,
	...demoGpuReading(id, Date.now()),
	temperatureC,
	powerW,
	powerLimitW: 450,
});

export const machineHandlers: RunHandlers = {
	compute: (_, { demo }) => {
		const queued = demo.runs.filter(({ status }) => status === "queued");
		return {
			python: "Python 3.12.8",
			interpreter: demo.python,
			freeDiskBytes: FREE_BYTES,
			processor: { name: "AMD Ryzen 9 7950X", cores: 32 },
			appleGpu: null,
			memoryBytes: 128 * GIB,
			limits: demo.limits,
			gpus: [gpu(0, 51, 181), gpu(1, 71, 377)],
			queue: {
				active: demo.runs.filter(({ status }) => isActiveRun(status)).length,
				queued: queued.length,
				waiting: queued.map(({ id }) => ({
					id,
					reason: "run",
					neededBytes: null,
				})),
			},
		};
	},
	gpuHistory: ({ minutes }) => demoGpuHistory(minutes, Date.now()),
	trainingSetup: () => ({
		state: "idle",
		problem: null,
		detail: null,
		isReady: true,
	}),
	setTrainingPython: ({ interpreter }, { update }) => {
		update((state) => ({ ...state, python: interpreter }));
		return { interpreter };
	},
	setLimits: (input, { demo, update }) => {
		const limits = {
			...demo.limits,
			...trainingLimitsSchema.partial().parse(input),
		};
		update((state) => ({ ...state, limits }));
		return limits;
	},
	codeSpace: () => ({
		workspacesBytes: 3_140_000_000,
		workspaces: [
			{ id: "demo-rank", name: "lora-rank-sweep", bytes: 2_210_000_000 },
			{ id: "demo-eval", name: "eval-harness", bytes: 930_000_000 },
		],
		savedCodeBytes: 4_300_000,
	}),
	runSizes: (_, { demo }) =>
		demo.runs.map(({ id, artifacts }) => ({
			id,
			bytes: artifacts.checkpoints.length * CHECKPOINT_BYTES,
		})),
	storage: (_, { demo }) => {
		const runs = demo.runs
			.filter(({ artifacts }) => artifacts.checkpoints.length > 0)
			.map(({ id, spec }) => ({
				id,
				name: spec.name,
				seed: spec.seed ?? null,
				bytes: CHECKPOINT_BYTES,
			}));
		return {
			freeBytes: FREE_BYTES,
			runsBytes: runs.reduce((sum, { bytes }) => sum + bytes, 0),
			modelsBytes: DEMO_MODELS.filter(({ id }) =>
				demo.downloads.includes(id),
			).reduce((sum, { parameters }) => sum + parameters * 2, 0),
			runs,
		};
	},
};
