import {
	type ExperimentCandidate,
	type RunSpec,
	runSpecSchema,
} from "@anvil/core";
import type { ComparedAnswer } from "./utils/answerChanges";
import type { SeedGroup } from "./utils/seedGroups";

const MINUTE = 60_000;
const START = Date.UTC(2026, 11, 20, 9, 0, 0);

export const RUN_IDS = {
	rank16: "00000000-0000-4000-8000-000000000016",
	rank32: "00000000-0000-4000-8000-000000000032",
	rank8: "00000000-0000-4000-8000-000000000008",
};

const spec = (name: string, rank: number, seed?: number): RunSpec =>
	runSpecSchema.parse({
		version: 1,
		name,
		command: "python3",
		args: ["train_lora.py", "--rank", String(rank), "--steps", "1200"],
		gpuCount: 1,
		seed,
	});

const STEPS = Array.from({ length: 25 }, (_, index) => index * 50);
const curve = (
	validation: (step: number) => number,
	train: (step: number) => number,
) =>
	STEPS.map((step) => ({
		step,
		values: { validation_loss: validation(step), loss: train(step) },
	}));

const run = (
	id: string,
	name: string,
	rank: number,
	minutes: number,
	samples: ReturnType<typeof curve>,
) => ({
	id,
	spec: spec(name, rank),
	status: "succeeded" as const,
	startedAt: START,
	finishedAt: START + minutes * MINUTE,
	progress: { samples },
});

export const CARD_RUNS = [
	run(
		RUN_IDS.rank16,
		"LoRA rank 16",
		16,
		24,
		curve(
			(step) => 0.634 + 1.206 * Math.exp(-step / 230),
			(step) => 0.52 + 1.36 * Math.exp(-step / 250),
		),
	),
	run(
		RUN_IDS.rank32,
		"LoRA rank 32",
		32,
		35,
		curve(
			(step) =>
				0.636 +
				1.194 * Math.exp(-step / 170) +
				Math.max(0, step - 700) * 0.000052,
			(step) => 0.39 + 1.48 * Math.exp(-step / 260),
		),
	),
	run(
		RUN_IDS.rank8,
		"LoRA rank 8",
		8,
		19,
		curve(
			(step) => 0.71 + 1.15 * Math.exp(-step / 260),
			(step) => 0.66 + 1.22 * Math.exp(-step / 270),
		),
	),
];

function group(name: string, values: number[]): SeedGroup {
	const ids = values.map((_, index) => `${name}-${index}`);
	const candidate: ExperimentCandidate = {
		runIds: ids,
		seeds: values.length,
		mean: values.reduce((sum, value) => sum + value, 0) / values.length,
		best: Math.min(...values),
		worst: Math.max(...values),
	};
	return {
		name,
		candidate,
		values: values.map((value, index) => ({
			runId: ids[index] as string,
			seed: index + 1,
			value,
		})),
	};
}

export const SEED_GROUPS = [
	group("LoRA rank 16", [0.632, 0.64, 0.655]),
	group("LoRA rank 32", [0.65, 0.662, 0.668]),
	group("LoRA rank 8", [0.711, 0.72, 0.731]),
];

export const STARTED_RUNS = (
	[
		["succeeded", 16, 4],
		["running", 16, 5],
		["queued", 32, 4],
		["queued", 32, 5],
	] as const
).map(([status, rank, seed]) => ({
	id: `started-${rank}-${seed}`,
	spec: spec(`LoRA rank ${rank}`, rank, seed),
	status,
	artifacts: {
		metrics: status === "succeeded" ? { validation_loss: 0.6371 } : null,
	},
}));

export const COMPARED_ANSWERS: ComparedAnswer[] = [
	{
		prompt: "Can I get a refund after 45 days?",
		expected: "It depends on your plan.",
		before: "It depends on your plan. The billing team can check it for you.",
		after: "No. Refunds are only available for 30 days.",
		isCorrect: false,
		change: "worse",
	},
	{
		prompt: "How do I reset my password?",
		expected: "Settings, then Security",
		before: "You can try to look for account options on the website.",
		after: "Open Settings, then Security, then choose Reset password.",
		isCorrect: true,
		change: "better",
	},
	{
		prompt: "What are your support hours?",
		expected: "weekdays",
		before: "Support is open on weekdays.",
		after: "Support is open on weekdays.",
		isCorrect: true,
		change: "same",
	},
];
