import { z } from "zod";

const argumentSchema = z
	.string()
	.max(4096)
	.refine((value) => !value.includes("\0"));

export const runEventKinds = [
	"run.completed",
	"run.failed",
	"eval.regressed",
] as const;
export type RunEventKind = (typeof runEventKinds)[number];

export const regressionSchema = z.strictObject({
	baselineRunId: z.uuid(),
	metric: z.string().min(1).max(100),
	direction: z.enum(["lower", "higher"]),
	tolerance: z.number().min(0).default(0),
});

export const runSpecSchema = z
	.strictObject({
		version: z.literal(1),
		name: z.string().trim().min(1).max(120),
		command: argumentSchema.pipe(z.string().min(1)),
		args: z.array(argumentSchema).max(128).default([]),
		gpuIds: z
			.array(z.number().int().min(0).max(255))
			.max(16)
			.refine(
				(ids) => new Set(ids).size === ids.length,
				"GPU IDs must be unique",
			)
			.default([]),
		gpuCount: z.number().int().min(1).max(16).optional(),
		regression: regressionSchema.optional(),
		notifyOn: z.array(z.enum(runEventKinds)).max(3).optional(),
	})
	.refine((spec) => !spec.gpuCount || !spec.gpuIds.length, {
		path: ["gpuCount"],
		message: "Choose a GPU count or specific GPU IDs",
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

export type RunMetrics = z.output<typeof runMetricsSchema>;
export type MetricChange = {
	metric: string;
	baseline: number;
	candidate: number;
	delta: number | null;
};

export function metricChange(
	metric: string,
	baseline: number,
	candidate: number,
): MetricChange {
	const delta = candidate - baseline;
	return {
		metric,
		baseline,
		candidate,
		delta: Number.isFinite(delta) ? delta : null,
	};
}
