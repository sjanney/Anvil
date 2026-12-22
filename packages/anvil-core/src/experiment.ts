import { z } from "zod";
import type { DataFingerprint, RunSpec, RunStatus } from "./run-spec";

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
		const values = group
			.map(({ value }) => value)
			.sort((a, b) => sign * (a - b));
		const candidate: ExperimentCandidate = {
			runIds: group.map(({ run }) => run.id),
			seeds: new Set(
				group.flatMap(({ run }) => (run.spec.seed ?? []) as number | []),
			).size,
			mean: values.reduce((sum, value) => sum + value, 0) / values.length,
			best: values[0] as number,
			worst: values.at(-1) as number,
		};
		return { key, candidate };
	});
	const candidates = summaries.map(({ candidate }) => candidate);
	const chosen = runs.find(({ id }) => id === baselineRunId);
	const baseline =
		(baselineRunId === null
			? candidates[0]
			: chosen &&
				summaries.find(({ key }) => key === setupKey(chosen))?.candidate) ??
		null;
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

function setupKey({ id, spec, code, data }: ExperimentRun) {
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
