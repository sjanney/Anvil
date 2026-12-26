import { z } from "zod";
import { RUN_SECONDS } from "./output-metrics";
import type { DataFingerprint, RunSpec, RunStatus } from "./run-spec";
import {
	compareSeeds,
	type SeedComparison,
	type SeedVerdict,
	type UnprovenReason,
} from "./seed-comparison";

export const experimentInputSchema = z.object({
	goal: z.string().trim().min(1).max(2000),
	metric: z
		.string()
		.trim()
		.min(1)
		.max(100)
		.describe(
			"Name of a number that each run reports: a key of metrics.json, a printed `METRIC name=value` or `name: value` line, or run_seconds for the time of the run. For example validation_loss",
		),
	direction: z.enum(["min", "max"]).describe("min when lower is better"),
	target: z.number().optional().describe("Metric value that meets the goal"),
	maxRuns: z.number().int().min(1).max(200).default(10),
	maxMinutes: z.number().int().min(1).max(43_200).default(360),
});

export type ExperimentInput = z.output<typeof experimentInputSchema>;

/** A test set decides the metric and the direction, so they can stay out. */
export const experimentStartSchema = experimentInputSchema.extend({
	metric: experimentInputSchema.shape.metric
		.optional()
		.describe(
			`${experimentInputSchema.shape.metric.description}. Not needed with testSet`,
		),
	direction: experimentInputSchema.shape.direction
		.optional()
		.describe("min when lower is better. Not needed with testSet"),
	testSet: z
		.string()
		.trim()
		.min(1)
		.max(120)
		.optional()
		.describe(
			"Saved test set that judges each run, such as math. After a run saves a checkpoint, evaluate it with this test set. The score then belongs to the run",
		),
});

export type ExperimentStart = z.output<typeof experimentStartSchema>;

export const experimentStatuses = [
	"active",
	"achieved",
	"finished",
	"stopped",
] as const;

export type ExperimentStatus = (typeof experimentStatuses)[number];

export interface ExperimentRun {
	id: string;
	spec: RunSpec;
	/** Identifies the code that ran. Runs of different code are never repeats. */
	code: string | null;
	/** What the run read. Runs on different or unknown data are never repeats. */
	data: DataFingerprint[] | null;
	status: RunStatus;
	metrics: Record<string, number> | null;
}

export interface ExperimentCandidate {
	runIds: string[];
	seeds: number;
	mean: number;
	best: number;
	worst: number;
}

export type CandidateVerdict = SeedVerdict;

export interface ExperimentResults {
	candidates: ExperimentCandidate[];
	baseline: ExperimentCandidate | null;
	best: ExperimentCandidate | null;
	verdict: CandidateVerdict | null;
	/** Why the verdict is `unproven`. The fields below are absent from an older host. */
	reason?: UnprovenReason | null;
	/** Seeds that both setups need in total to settle it. Null when too many. */
	seedsNeeded?: number | null;
	/** The best setup minus the baseline. */
	difference?: SeedComparison["difference"];
	/** Set when runs finished but none has the metric: the names that they do have. */
	otherMetrics?: string[] | null;
	targetMet: boolean;
}

export function experimentResults(
	runs: readonly ExperimentRun[],
	{
		metric,
		direction,
		target,
		baselineRunId = null,
	}: {
		metric: string;
		direction: "min" | "max";
		target: number | null;
		/** Any run of the setup to compare with. Without it, the first setup that finished. */
		baselineRunId?: string | null;
	},
): ExperimentResults {
	const sign = direction === "min" ? 1 : -1;
	const groups = new Map<string, { run: ExperimentRun; value: number }[]>();
	for (const run of runs) {
		const value = run.metrics?.[metric];
		if (run.status !== "succeeded" || value === undefined) continue;
		const key = setupKey(run);
		groups.set(key, [...(groups.get(key) ?? []), { run, value }]);
	}
	const summaries = [...groups].map(([key, group]) => {
		const bySeed = new Map<number, number[]>();
		for (const { run, value } of group)
			if (run.spec.seed !== undefined)
				bySeed.set(run.spec.seed, [
					...(bySeed.get(run.spec.seed) ?? []),
					value,
				]);
		const values = group
			.map(({ value }) => value)
			.sort((a, b) => sign * (a - b));
		const candidate: ExperimentCandidate = {
			runIds: group.map(({ run }) => run.id),
			seeds: bySeed.size,
			mean: average(values),
			best: values[0] as number,
			worst: values.at(-1) as number,
		};
		// The same seed again shows no more luck than once.
		return { key, candidate, seedValues: [...bySeed.values()].map(average) };
	});
	const candidates = summaries.map(({ candidate }) => candidate);
	const chosen = runs.find(({ id }) => id === baselineRunId);
	const baselineSetup =
		baselineRunId === null
			? summaries[0]
			: chosen && summaries.find(({ key }) => key === setupKey(chosen));
	const bestSetup = [...summaries].sort(
		(a, b) => sign * (a.candidate.mean - b.candidate.mean),
	)[0];
	candidates.sort((a, b) => sign * (a.mean - b.mean));
	const comparison =
		bestSetup && baselineSetup && bestSetup !== baselineSetup
			? compareSeeds(bestSetup.seedValues, baselineSetup.seedValues, {
					direction,
					tries: summaries.length - 1,
				})
			: null;
	return {
		candidates,
		baseline: baselineSetup?.candidate ?? null,
		best: bestSetup?.candidate ?? null,
		verdict: comparison?.verdict ?? null,
		reason: comparison?.reason ?? null,
		seedsNeeded: comparison?.seedsNeeded ?? null,
		difference: comparison?.difference ?? null,
		otherMetrics: otherMetrics(runs, metric),
		targetMet:
			target !== null &&
			candidates.some(({ worst }) => sign * (worst - target) <= 0),
	};
}

const average = (values: number[]) =>
	values.reduce((sum, value) => sum + value, 0) / values.length;

/** Finds a metric name that no run writes, before it uses up the budget. */
function otherMetrics(runs: readonly ExperimentRun[], metric: string) {
	const finished = runs.filter(
		({ status, metrics }) => status === "succeeded" && metrics,
	);
	if (
		finished.length === 0 ||
		finished.some(({ metrics }) => metrics && metric in metrics)
	)
		return null;
	// Anvil measures the time of every run, so it says nothing about the script.
	const written = finished.flatMap(({ metrics }) =>
		Object.keys(metrics ?? {}).filter((name) => name !== RUN_SECONDS),
	);
	return [...new Set(written)].sort();
}

type Setup = Pick<ExperimentRun, "id" | "spec" | "code" | "data">;

/** True if both runs do the same work: the same setup, code, data and seed. */
export const isSameWork = (a: Setup, b: Setup) =>
	a.spec.seed === b.spec.seed && setupKey(a) === setupKey(b);

function setupKey({ id, spec, code, data }: Setup) {
	const { name: _, seed: __, limits: ___, ...setup } = spec;
	const paths = spec.data ?? [];
	const hashes = paths.map(
		(path) => data?.find((entry) => entry.path === path)?.hash,
	);
	return JSON.stringify([
		code ?? id,
		hashes.every(Boolean) ? hashes : id,
		setup,
	]);
}
