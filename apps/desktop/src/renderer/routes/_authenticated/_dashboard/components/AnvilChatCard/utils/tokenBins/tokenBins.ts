export type TokenLengths = readonly (readonly [
	tokens: number,
	count: number,
])[];

const MAX_BINS = 24;

/** Equal bins over all the lengths. The width is a power of two. */
export function tokenBins(lengths: TokenLengths) {
	const longest = lengths.at(-1)?.[0] ?? 0;
	let width = 8;
	while (width * MAX_BINS < longest) width *= 2;
	const bins = Array.from(
		{ length: Math.max(1, Math.ceil(longest / width)) },
		(_, index) => ({
			from: index * width + 1,
			to: (index + 1) * width,
			count: 0,
		}),
	);
	for (const [tokens, count] of lengths) {
		const bin = bins[Math.max(0, Math.ceil(tokens / width) - 1)];
		if (bin) bin.count += count;
	}
	return { bins, width };
}

export function countLonger(lengths: TokenLengths, limit: number) {
	return lengths.reduce(
		(sum, [tokens, count]) => (tokens > limit ? sum + count : sum),
		0,
	);
}
