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
