import type { AnvilRunCardViewProps } from "./AnvilRunCardView";

export const NOW = Date.UTC(2026, 11, 20, 16, 30, 0);

const MINUTE = 60_000;

export const RUNNING_RUN: AnvilRunCardViewProps["run"] = {
	spec: {
		version: 1,
		name: "Llama 3.2 1B · LoRA on support tickets",
		command: "python3",
		args: ["-u", "train_lora.py", "--config", "configs/support.yaml"],
		gpuIds: [0],
	},
	status: "running",
	createdAt: NOW - 14 * MINUTE,
	startedAt: NOW - 12 * MINUTE,
	finishedAt: null,
	exitCode: null,
	logTail: [
		"Loading checkpoint shards: 100%|██████████| 2/2",
		"trainable params: 5,636,096 || all params: 1,241,450,496 || trainable%: 0.454",
		"step 180/600  loss 1.412  lr 1.9e-4  grad_norm 0.88",
		"step 200/600  loss 1.367  lr 1.8e-4  grad_norm 0.81",
		"step 220/600  loss 1.331  lr 1.8e-4  grad_norm 0.79",
	].join("\n"),
};

export const QUEUED_RUN: AnvilRunCardViewProps["run"] = {
	...RUNNING_RUN,
	status: "queued",
	startedAt: null,
	logTail: "",
};

export const SUCCEEDED_RUN: AnvilRunCardViewProps["run"] = {
	...RUNNING_RUN,
	status: "succeeded",
	finishedAt: NOW - MINUTE,
	exitCode: 0,
};

export const SUCCEEDED_METRICS = {
	eval_loss: 1.1842,
	eval_accuracy: 0.8731,
	train_loss: 1.0517,
	perplexity: 3.268,
	tokens_per_second: 4120.5,
	epoch: 3,
};

export const FAILED_RUN: AnvilRunCardViewProps["run"] = {
	...RUNNING_RUN,
	status: "failed",
	finishedAt: NOW - 9 * MINUTE,
	exitCode: 1,
	logTail: [
		"step 20/600  loss 2.104  lr 2.0e-4  grad_norm 1.42",
		"Traceback (most recent call last):",
		'  File "train_lora.py", line 88, in <module>',
		"torch.OutOfMemoryError: CUDA out of memory. Tried to allocate 2.00 GiB",
	].join("\n"),
};

/** Held-out rows get worse after step 120, while the training loss still falls. */
export const OVERFITTING_SAMPLES = [2.2, 1.8, 1.6, 1.64, 1.7, 1.79].map(
	(validation, index) => ({
		step: (index + 1) * 40,
		values: {
			loss: [2.1, 1.7, 1.4, 1.2, 1.05, 0.9][index] ?? 0,
			validation_loss: validation,
			lr: 0.0002,
		},
	}),
);

export const SAMPLES = [2.1, 1.7, 1.52, 1.41, 1.36, 1.33].map(
	(loss, index) => ({ step: (index + 1) * 40, values: { loss } }),
);
