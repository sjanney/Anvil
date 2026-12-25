import { compareSeeds, type SeedComparison } from "@anvil/core";
import type { Direction } from "./formats";
import type { Comparison } from "./plan";

export type AuditVerdict = "holds-up" | "worse" | "not-proven";

export interface JudgedComparison {
	candidate: string;
	reference: string;
	verdict: AuditVerdict;
	/** Why it is not proven. */
	reason: SeedComparison["reason"];
	/** More good runs of each commit that would likely settle it, or null if too many. */
	moreRuns: number | null;
	/** Improvement in the logged runs. Positive is better. */
	loggedGain: number;
	/** Improvement in the fresh runs, with its likely range. Positive is better. */
	freshGain: { value: number; low: number; high: number } | null;
	candidateRuns: number;
	referenceRuns: number;
}

export function judge(
	{ candidate, reference }: Comparison,
	values: (sha: string) => number[],
	{ direction, tries }: { direction: Direction; tries: number },
): JudgedComparison {
	const a = values(candidate.sha);
	const b = values(reference.sha);
	const result = compareSeeds(a, b, { direction, tries });
	const better = direction === "min" ? -1 : 1;
	const difference = result.difference;
	return {
		candidate: candidate.sha,
		reference: reference.sha,
		verdict:
			result.verdict === "better"
				? "holds-up"
				: result.verdict === "worse"
					? "worse"
					: "not-proven",
		reason: result.reason,
		moreRuns:
			result.seedsNeeded === null
				? null
				: Math.max(1, result.seedsNeeded - Math.min(a.length, b.length)),
		loggedGain: better * (candidate.logged - reference.logged),
		freshGain: difference && {
			value: better * difference.value,
			low: Math.min(better * difference.low, better * difference.high),
			high: Math.max(better * difference.low, better * difference.high),
		},
		candidateRuns: a.length,
		referenceRuns: b.length,
	};
}

export function verdictText(judged: JudgedComparison) {
	if (judged.verdict === "holds-up") return "holds up";
	if (judged.verdict === "worse") return "worse";
	if (judged.reason === "same_every_seed")
		return "not proven: every run gave the same number, so luck cannot be measured";
	if (judged.reason === "seeds")
		return "not proven, needs at least 2 good runs of each";
	return judged.moreRuns === null
		? "not proven: the difference is too small to show with 10 runs"
		: `not proven, needs ${judged.moreRuns} more ${judged.moreRuns === 1 ? "run" : "runs"} of each`;
}

export interface ValueComparison {
	verdict: AuditVerdict;
	text: string;
	/** Improvement of the candidate, with its likely range. Positive is better. */
	gain: { value: number; low: number; high: number } | null;
	moreRuns: number | null;
}

/** Compares two lists of results, such as the scores of several seeds of two setups. */
export function compareValues(
	candidate: readonly number[],
	reference: readonly number[],
	{ direction, tries }: { direction: Direction; tries: number },
): ValueComparison {
	const judged = judge(
		{
			candidate: { sha: "candidate", logged: 0 },
			reference: { sha: "reference", logged: 0 },
		} as Comparison,
		(name) => [...(name === "candidate" ? candidate : reference)],
		{ direction, tries },
	);
	return {
		verdict: judged.verdict,
		text: verdictText(judged).replace(" of each", " of each side"),
		gain: judged.freshGain,
		moreRuns: judged.moreRuns,
	};
}
