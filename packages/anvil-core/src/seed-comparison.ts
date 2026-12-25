/** How often a setup that is not better may be called better, over all tries. */
const FALSE_WINS = 0.05;
/** Asking for more seeds than this costs more than the answer is worth. */
const MAX_SEEDS = 10;
const TAIL_STEPS = 2000;

export type SeedVerdict = "better" | "worse" | "unproven";

/**
 * Why there is no proof. `seeds`: a setup has fewer than two. `close`: the seeds
 * change the result as much as the setups do. `same_every_seed`: the seed changed
 * nothing, so it says nothing about luck.
 */
export type UnprovenReason = "seeds" | "close" | "same_every_seed";

export interface SeedComparison {
	verdict: SeedVerdict;
	reason: UnprovenReason | null;
	/** Candidate minus reference. The true difference is likely from low to high. */
	difference: { value: number; low: number; high: number } | null;
	/** Seeds that each setup needs in total for a proof, or null if too many. */
	seedsNeeded: number | null;
}

/**
 * Compares two setups by the results of their seeds, with Welch's t-test. More
 * `tries` need a larger difference, because the best of many is partly luck.
 */
export function compareSeeds(
	candidate: readonly number[],
	reference: readonly number[],
	{ direction, tries }: { direction: "min" | "max"; tries: number },
): SeedComparison {
	const a = summary(candidate);
	const b = summary(reference);
	if (a.count < 2 || b.count < 2)
		return {
			verdict: "unproven",
			reason: "seeds",
			difference: null,
			seedsNeeded: 2,
		};
	const value = a.mean - b.mean;
	if (a.variance === 0 && b.variance === 0)
		return {
			verdict: "unproven",
			reason: "same_every_seed",
			difference: { value, low: value, high: value },
			seedsNeeded: null,
		};
	const share = FALSE_WINS / Math.max(1, tries);
	const margin = likelyMargin(a, b, share);
	const difference = { value, low: value - margin, high: value + margin };
	if (Math.abs(value) > margin)
		return {
			verdict: value < 0 === (direction === "min") ? "better" : "worse",
			reason: null,
			difference,
			seedsNeeded: null,
		};
	let seedsNeeded: number | null = null;
	for (
		let count = Math.min(a.count, b.count) + 1;
		count <= MAX_SEEDS && seedsNeeded === null;
		count++
	) {
		const more = (side: Summary) => ({
			...side,
			count: Math.max(side.count, count),
		});
		if (Math.abs(value) > likelyMargin(more(a), more(b), share))
			seedsNeeded = count;
	}
	return { verdict: "unproven", reason: "close", difference, seedsNeeded };
}

interface Summary {
	count: number;
	mean: number;
	variance: number;
}

function summary(values: readonly number[]): Summary {
	const count = values.length;
	const mean = values.reduce((sum, value) => sum + value, 0) / count;
	// Rounding must not turn equal results into a tiny spread.
	const isSame = values.every((value) => value === values[0]);
	const variance = isSame
		? 0
		: values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (count - 1);
	return { count, mean, variance };
}

function likelyMargin(a: Summary, b: Summary, share: number) {
	const errorA = a.variance / a.count;
	const errorB = b.variance / b.count;
	const freedom =
		(errorA + errorB) ** 2 /
		(errorA ** 2 / (a.count - 1) + errorB ** 2 / (b.count - 1));
	return criticalT(freedom, share) * Math.sqrt(errorA + errorB);
}

/**
 * The value that Student's t exceeds with this probability. With
 * t = sqrt(freedom) * tan(angle), the density is cos(angle)^(freedom - 1).
 */
export function criticalT(freedom: number, probability: number) {
	const step = Math.PI / 2 / TAIL_STEPS;
	const slices = Array.from(
		{ length: TAIL_STEPS },
		(_, index) => Math.sin((index + 0.5) * step) ** (freedom - 1),
	);
	const wanted = 2 * probability * slices.reduce((sum, slice) => sum + slice);
	let tail = 0;
	let index = 0;
	while (tail + (slices[index] as number) < wanted)
		tail += slices[index++] as number;
	const fromEnd = (index + (wanted - tail) / (slices[index] as number)) * step;
	return Math.sqrt(freedom) / Math.tan(fromEnd);
}
