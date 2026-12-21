import { z } from "zod";

const argumentSchema = z
	.string()
	.max(4096)
	.refine((value) => !value.includes("\0"));

export const runSpecSchema = z.strictObject({
	version: z.literal(1),
	name: z.string().trim().min(1).max(120),
	command: argumentSchema.pipe(z.string().min(1)),
	args: z.array(argumentSchema).max(128).default([]),
	gpuIds: z.array(z.number().int().min(0).max(255)).max(16).default([]),
});

export type RunSpec = z.output<typeof runSpecSchema>;

export const runStatuses = [
	"queued",
	"running",
	"canceling",
	"succeeded",
	"failed",
	"canceled",
	"interrupted",
] as const;

export type RunStatus = (typeof runStatuses)[number];

export const runMetricsSchema = z.record(z.string().max(100), z.number());

export interface RunMetricSample {
	step: number;
	values: Record<string, number>;
}

export interface RunCheckpoint {
	name: string;
	sizeBytes: number | null;
	updatedAt: number;
}

export interface RunConfiguration {
	recipe: "linear-regression" | "project-script" | "evaluation";
	model?: string;
	dataset?: string;
}

export interface RunProvenance {
	workspaceId: string | null;
	commit: string | null;
	dirty: boolean | null;
}

export interface TrainingCompute {
	python: string | null;
	gpus: {
		id: number;
		name: string;
		memoryMiB: number | null;
		usedMiB: number | null;
		utilization: number | null;
	}[];
	freeDiskBytes: number | null;
}
