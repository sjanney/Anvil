import type { RunCheckpoint, RunSpec } from "@anvil/core";
import type { ExperimentRecord } from "./experiments/$experimentId/components/ExperimentRecordView";

export const NOW = Date.UTC(2026, 11, 20, 16, 30, 0);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const LORA: RunSpec = {
	version: 1,
	name: "Llama 3.2 1B · LoRA on support tickets",
	command: "python3",
	args: ["-u", "train_lora.py", "--config", "configs/support.yaml"],
	gpuIds: [0],
};

export const PROJECTS = [
	{ id: "proj-support", name: "support-bot" },
	{ id: "proj-tiny", name: "tiny-stories" },
];

export const PROJECT_NAMES = new Map(
	PROJECTS.map(({ id, name }) => [id, name]),
);

const [RUNNING_RUN, QUEUED_RUN, SUCCEEDED_RUN, FAILED_RUN] = [
	{
		id: "6f1f3a52-2b7e-4c0e-9a51-0c3a7f1e2d11",
		projectId: "proj-support",
		spec: LORA,
		status: "running" as const,
		createdAt: NOW - 14 * MINUTE,
		startedAt: NOW - 12 * MINUTE,
		finishedAt: null,
		exitCode: null,
	},
	{
		id: "8a2c9d41-77b0-4d8e-8f3c-5b6e1a9c4f22",
		projectId: "proj-support",
		spec: { ...LORA, name: "Llama 3.2 1B · LoRA rank 32" },
		status: "queued" as const,
		createdAt: NOW - 3 * MINUTE,
		startedAt: null,
		finishedAt: null,
		exitCode: null,
	},
	{
		id: "1d7e5b30-4c2a-4f6b-b8d9-2e0f3a6c7b33",
		projectId: "proj-tiny",
		spec: {
			version: 1,
			name: "TinyStories 15M from scratch",
			command: "python3",
			args: ["-u", "pretrain.py", "--layers", "6", "--dim", "288"],
			gpuIds: [0],
		} satisfies RunSpec,
		status: "succeeded" as const,
		createdAt: NOW - 26 * HOUR,
		startedAt: NOW - 26 * HOUR,
		finishedAt: NOW - 22 * HOUR,
		exitCode: 0,
	},
	{
		id: "c4b8e2f9-0a1d-4e7c-9b3f-6d5a8e2c1f44",
		projectId: "proj-support",
		spec: { ...LORA, name: "Llama 3.2 3B · LoRA on support tickets" },
		status: "failed" as const,
		createdAt: NOW - 3 * HOUR,
		startedAt: NOW - 3 * HOUR,
		finishedAt: NOW - 3 * HOUR + 4 * MINUTE,
		exitCode: 1,
	},
] as const;

export const RUNS = [RUNNING_RUN, QUEUED_RUN, SUCCEEDED_RUN, FAILED_RUN];

export const RUNNING_RECORD = {
	...RUNNING_RUN,
	logTail: [
		"Loading checkpoint shards: 100%|██████████| 2/2",
		"trainable params: 5,636,096 || all params: 1,241,450,496 || trainable%: 0.454",
		"step 180/600  loss 1.412  lr 1.9e-4  grad_norm 0.88",
		"step 200/600  loss 1.367  lr 1.8e-4  grad_norm 0.81",
		"step 220/600  loss 1.331  lr 1.8e-4  grad_norm 0.79",
	].join("\n"),
	logTruncated: false,
	artifacts: {
		path: "/Users/alex/.anvil/local/runs/6f1f3a52-2b7e-4c0e-9a51-0c3a7f1e2d11",
		metrics: null,
		checkpoints: ["step-200"],
	},
};

const savedModel = (name: string): RunCheckpoint => ({
	name,
	sizeBytes: 61_000_000,
	updatedAt: NOW - 22 * HOUR,
	format: "model",
	baseModel: null,
});

export const COMPLETED_RECORD = {
	...SUCCEEDED_RUN,
	logTail: "epoch 3/3  val_loss 1.842\nsaved checkpoints/final",
	logTruncated: true,
	artifacts: {
		path: "/Users/alex/.anvil/local/runs/1d7e5b30-4c2a-4f6b-b8d9-2e0f3a6c7b33",
		metrics: {
			val_loss: 1.8421,
			val_perplexity: 6.311,
			train_loss: 1.7012,
			tokens_seen: 412_000_000,
			epoch: 3,
		},
		checkpoints: ["epoch-1", "epoch-2", "final"],
	},
	progress: {
		samples: [],
		checkpoints: ["epoch-1", "epoch-2", "final"].map(savedModel),
	},
};

export const FAILED_RECORD = {
	...FAILED_RUN,
	logTail: [
		"step 20/600  loss 2.104  lr 2.0e-4  grad_norm 1.42",
		"Traceback (most recent call last):",
		'  File "train_lora.py", line 88, in <module>',
		"torch.OutOfMemoryError: CUDA out of memory. Tried to allocate 2.00 GiB",
	].join("\n"),
	logTruncated: false,
	artifacts: {
		path: "/Users/alex/.anvil/local/runs/c4b8e2f9-0a1d-4e7c-9b3f-6d5a8e2c1f44",
		metrics: null,
		checkpoints: [],
	},
};

export const LORA_RANK_32_RECORD = {
	...QUEUED_RUN,
	status: "succeeded" as const,
	startedAt: NOW - 50 * MINUTE,
	finishedAt: NOW - 20 * MINUTE,
	exitCode: 0,
	spec: {
		...QUEUED_RUN.spec,
		args: [
			"-u",
			"train_lora.py",
			"--config",
			"configs/support.yaml",
			"--rank",
			"32",
		],
	},
	logTail: "",
	logTruncated: false,
	artifacts: {
		path: "/Users/alex/.anvil/local/runs/8a2c9d41-77b0-4d8e-8f3c-5b6e1a9c4f22",
		metrics: { eval_loss: 1.1206, eval_accuracy: 0.8812, train_loss: 0.9934 },
		checkpoints: ["step-300", "final"],
	},
};

export const LORA_RANK_16_RECORD = {
	...RUNNING_RECORD,
	status: "succeeded" as const,
	finishedAt: NOW - 2 * MINUTE,
	exitCode: 0,
	artifacts: {
		...RUNNING_RECORD.artifacts,
		metrics: { eval_loss: 1.1842, eval_accuracy: 0.8731, train_loss: 1.0517 },
		checkpoints: ["step-200", "step-400", "final"],
	},
};

const setup = (runIds: string[], mean: number, spread: number) => ({
	runIds,
	seeds: runIds.length,
	mean,
	best: mean - spread,
	worst: mean + spread,
});

const RANK_16 = setup(["rank-16-a", "rank-16-b"], 0.642, 0.004);
const RANK_8 = setup(["rank-8-a", "rank-8-b"], 0.721, 0.006);

export const EXPERIMENT: ExperimentRecord = {
	id: "00000000-0000-4000-a000-000000000001",
	goal: "Lower the validation loss without a larger model",
	metric: "validation_loss",
	direction: "min",
	target: 0.65,
	maxRuns: 10,
	maxMinutes: 240,
	status: "active",
	conclusion: null,
	budget: { runsLeft: 6, msLeft: 150 * MINUTE },
	results: {
		best: RANK_16,
		baseline: RANK_8,
		verdict: "better",
		difference: { value: -0.079, low: -0.099, high: -0.059 },
		targetMet: true,
		candidates: [RANK_16, RANK_8],
	},
	runs: [
		{ id: "rank-16-b", rank: 16, seed: 1, value: 0.646 },
		{ id: "rank-16-a", rank: 16, seed: 0, value: 0.638 },
		{ id: "rank-8-b", rank: 8, seed: 1, value: 0.727 },
		{ id: "rank-8-a", rank: 8, seed: 0, value: 0.715 },
	].map(({ rank, ...run }) => ({
		...run,
		name: `LoRA rank ${rank}`,
		status: "succeeded",
		hypothesis:
			run.id === "rank-16-a" ? "A larger adapter keeps more detail" : null,
		conclusion: null,
	})),
};
