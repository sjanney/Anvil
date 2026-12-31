import { z } from "zod";
import type { RecipeId } from "./recipes";

const argumentSchema = z
	.string()
	.max(32_768)
	.refine((value) => !value.includes("\0"));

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
			.default([])
			.describe(
				"Specific GPUs to use. The run waits until all of them are free.",
			),
		gpuCount: z
			.number()
			.int()
			.min(1)
			.max(16)
			.optional()
			.describe("Number of GPUs to use. Anvil picks free ones."),
		seed: z
			.number()
			.int()
			.min(0)
			.max(2 ** 32 - 1)
			.optional()
			.describe("Random seed. The script reads it from ANVIL_SEED."),
		data: z
			.array(argumentSchema.pipe(z.string().min(1)))
			.max(16)
			.optional()
			.describe(
				"Dataset files or folders, relative to the project. Anvil fingerprints them.",
			),
		limits: z
			.strictObject({
				maxMinutes: z.number().int().min(1).optional(),
				stallMinutes: z.number().int().min(1).optional(),
				stopOnDivergence: z.boolean().optional(),
				minFreeDiskGiB: z.number().min(0).max(100_000).optional(),
			})
			.optional()
			.describe(
				"Limits for this run. maxMinutes and minFreeDiskGiB can only lower the host's values.",
			),
		resume: z
			.strictObject({
				runId: z.uuid(),
				checkpoint: z
					.string()
					.min(1)
					.max(255)
					.refine((name) => !/[\\/\0]/.test(name) && !/^\.+$/.test(name)),
			})
			.optional()
			.describe(
				"Checkpoint to continue from. The script reads its path from ANVIL_RESUME_FROM.",
			),
	})
	.refine((spec) => !spec.gpuCount || spec.gpuIds.length === 0, {
		path: ["gpuCount"],
		message: "Choose a GPU count or specific GPU IDs",
	});

export type RunSpec = z.output<typeof runSpecSchema>;

export function wantsGpu(spec: RunSpec) {
	return !!spec.gpuCount || spec.gpuIds.length > 0;
}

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

/** The run is on a machine now. */
export const activeRunStatuses = [
	"running",
	"canceling",
] as const satisfies readonly RunStatus[];

/** The run waits or is active, so it can still change. */
export const unfinishedRunStatuses = [
	"queued",
	...activeRunStatuses,
] as const satisfies readonly RunStatus[];

export type ActiveRunStatus = (typeof activeRunStatuses)[number];
export type UnfinishedRunStatus = (typeof unfinishedRunStatuses)[number];
export type CancelableRunStatus = (typeof cancelableRunStatuses)[number];

/** A person or an agent can still ask the run to stop. */
export const cancelableRunStatuses = [
	"queued",
	"running",
] as const satisfies readonly RunStatus[];

export const isCancelableRun = (
	status: RunStatus | undefined,
): status is CancelableRunStatus =>
	cancelableRunStatuses.some((entry) => entry === status);

export const isActiveRun = (
	status: RunStatus | undefined,
): status is ActiveRunStatus =>
	activeRunStatuses.some((entry) => entry === status);

export const isUnfinishedRun = (
	status: RunStatus | undefined,
): status is UnfinishedRunStatus =>
	unfinishedRunStatuses.some((entry) => entry === status);

export const runMetricsSchema = z.record(z.string().max(100), z.number());

export interface RunMetricSample {
	step: number;
	values: Record<string, number>;
	/** Active time of the run at this step. Absent when Anvil did not see it. */
	seconds?: number;
}

export interface RunCheckpoint {
	name: string;
	sizeBytes: number | null;
	updatedAt: number;
	/** What Anvil can open here. Null when it only knows that the files exist. */
	format: CheckpointFormat | null;
	/** The model that an adapter changes. */
	baseModel: string | null;
	/** The training step that saved it, when Anvil knows it. */
	step?: number;
	validationLoss?: number;
	/** The best score of its run. */
	best?: boolean;
	/** A person asked Anvil to keep it. */
	kept?: boolean;
}

export type CheckpointFormat = "tiny-text" | "adapter" | "model";

export interface RunConfiguration {
	recipe: RecipeId | "evaluation";
	model?: string;
	dataset?: string;
	/** The saved test set of an evaluation, with its version: `math@2`. */
	testSet?: string;
	/** The run whose checkpoint an evaluation scores. */
	scoredRunId?: string;
}

/** An evaluation scores a model. It is a run, but it trains nothing. */
export const isEvaluation = (run: {
	configuration?: Pick<RunConfiguration, "recipe"> | null;
}) => run.configuration?.recipe === "evaluation";

export interface RunProvenance {
	workspaceId: string | null;
	commit: string | null;
	dirty: boolean | null;
	/** Git tree of the code, uncommitted changes included. Equal trees are equal code. */
	tree?: string | null;
	/** Like `tree`, without the files that scripts write. Decides if runs are repeats. */
	code?: string | null;
	/** Git commit that holds the exact code, uncommitted changes included. */
	snapshot?: string | null;
	/** The code changed between the launch and the start of the run. */
	changedSinceLaunch?: boolean;
	/** The run used a copy of a saved snapshot, not the live checkout. */
	exact?: boolean;
	/** The result of another person that this run repeats. */
	shared?: SharedOrigin;
	environment?: RunEnvironment | null;
	/** This computer. Missing for older runs, and for runs on another machine. */
	machine?: RunMachine;
	data?: DataFingerprint[];
}

export interface SharedOrigin {
	id: string;
	name: string;
	metrics: Record<string, number> | null;
	model?: { id: string; revision: string | null };
	dataset?: { id: string; revision: string | null };
}

export interface RunMachine {
	system: string;
	processor: string | null;
	cores: number;
	memoryGiB: number;
	gpuDriver: string | null;
}

export interface RunEnvironment {
	python: string;
	platform: string;
	packages: Record<string, string>;
}

export interface DataFingerprint {
	path: string;
	/** `metadata` covers names, sizes and times only, for data too large to read. */
	kind: "content" | "metadata" | "missing";
	hash: string | null;
	bytes: number;
}

export const runStopReasons = [
	"time_limit",
	"stalled",
	"diverged",
	"disk_low",
	"budget",
] as const;

export type RunStopReason = (typeof runStopReasons)[number];

export const trainingLimitsSchema = z.strictObject({
	maxRunMinutes: z.number().int().min(1).max(43_200),
	maxQueuedRuns: z.number().int().min(1).max(1000),
	minFreeDiskGiB: z.number().min(0).max(100_000),
	stallMinutes: z.number().int().min(1).max(43_200),
	/** When a run ends, keep its best checkpoint and this many of the last. 0 keeps all. */
	keepLastCheckpoints: z.number().int().min(0).max(1000),
	/** Keep a Mac from going to sleep by itself during a run. */
	keepAwake: z.boolean(),
});

export type TrainingLimits = z.output<typeof trainingLimitsSchema>;

export const DEFAULT_TRAINING_LIMITS: TrainingLimits = {
	maxRunMinutes: 360,
	maxQueuedRuns: 20,
	minFreeDiskGiB: 10,
	stallMinutes: 30,
	keepLastCheckpoints: 0,
	keepAwake: true,
};

/** For built-in runs that save a few kilobytes. */
export const SMALL_RUN_DISK_GIB = 0.5;

export function minFreeDiskGiB(spec: RunSpec, limits: TrainingLimits) {
	return Math.min(
		spec.limits?.minFreeDiskGiB ?? limits.minFreeDiskGiB,
		limits.minFreeDiskGiB,
	);
}

/** The time limit of a run. A run can only lower the limit of its host. */
export function runTimeLimit(
	spec: Pick<RunSpec, "limits">,
	{ maxRunMinutes }: Pick<TrainingLimits, "maxRunMinutes">,
) {
	return Math.min(maxRunMinutes, spec.limits?.maxMinutes ?? maxRunMinutes);
}

export interface TrainingCompute {
	python: string | null;
	processor: { name: string; cores: number } | null;
	/** The GPU of an Apple chip. It shares the system memory. */
	appleGpu: {
		name: string;
		utilization?: number | null;
		usedMiB?: number | null;
	} | null;
	memoryBytes: number;
	gpus: {
		id: number;
		name: string;
		memoryMiB: number | null;
		usedMiB: number | null;
		utilization: number | null;
		/** Absent from a host older than these fields. */
		temperatureC?: number | null;
		powerW?: number | null;
		powerLimitW?: number | null;
	}[];
	freeDiskBytes: number | null;
}
