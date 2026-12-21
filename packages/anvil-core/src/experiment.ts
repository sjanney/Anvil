import { z } from "zod";
import type { RunSpec, RunStatus } from "./run-spec";

export const experimentInputSchema = z.object({
	goal: z.string().trim().min(1).max(2000),
	metric: z
		.string()
		.trim()
		.min(1)
		.max(100)
		.describe("Name of a number in metrics.json, for example validation_loss"),
	direction: z.enum(["min", "max"]).describe("min when lower is better"),
	target: z.number().optional().describe("Metric value that meets the goal"),
	maxRuns: z.number().int().min(1).max(200).default(10),
	maxMinutes: z.number().int().min(1).max(43_200).default(360),
});

export type ExperimentInput = z.output<typeof experimentInputSchema>;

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

/**
 * `better` and `worse` need two or more seeds on each side, with no overlap
 * between their results. Anything less is `unproven`.
 */
export type CandidateVerdict = "better" | "worse" | "unproven";

export interface ExperimentResults {
	candidates: ExperimentCandidate[];
	baseline: ExperimentCandidate | null;
	best: ExperimentCandidate | null;
	verdict: CandidateVerdict | null;
	targetMet: boolean;
}

export function experimentResults(
	runs: readonly ExperimentRun[],
	{
		metric,
		direction,
		target,
	}: { metric: string; direction: "min" | "max"; target: number | null },
): ExperimentResults {
	const sign = direction === "min" ? 1 : -1;
	const groups = new Map<string, { run: ExperimentRun; value: number }[]>();
	for (const run of runs) {
		const value = run.metrics?.[metric];
		if (run.status !== "succeeded" || value === undefined) continue;
		const { name: _, seed: __, limits: ___, ...setup } = run.spec;
		const key = JSON.stringify([run.code ?? run.id, setup]);
		groups.set(key, [...(groups.get(key) ?? []), { run, value }]);
	}
	const candidates = [...groups.values()].map((group) => {
		const values = group
			.map(({ value }) => value)
			.sort((a, b) => sign * (a - b));
		return {
			runIds: group.map(({ run }) => run.id),
			seeds: new Set(
				group.flatMap(({ run }) => (run.spec.seed ?? []) as number | []),
			).size,
			mean: values.reduce((sum, value) => sum + value, 0) / values.length,
			best: values[0] as number,
			worst: values.at(-1) as number,
		};
	});
	const baseline = candidates[0] ?? null;
	candidates.sort((a, b) => sign * (a.mean - b.mean));
	const best = candidates[0] ?? null;
	return {
		candidates,
		baseline,
		best,
		verdict:
			best && baseline && best !== baseline
				? compareCandidates(best, baseline, direction)
				: null,
		targetMet:
			target !== null &&
			candidates.some(({ worst }) => sign * (worst - target) <= 0),
	};
}

export function compareCandidates(
	candidate: ExperimentCandidate,
	reference: ExperimentCandidate,
	direction: "min" | "max",
): CandidateVerdict {
	if (candidate.seeds < 2 || reference.seeds < 2) return "unproven";
	const sign = direction === "min" ? 1 : -1;
	if (sign * (candidate.worst - reference.best) < 0) return "better";
	if (sign * (candidate.best - reference.worst) > 0) return "worse";
	return "unproven";
}
