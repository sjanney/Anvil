const MAX_POINTS = 32;
const PAD = 1.5;

/** Null when there are too few values to show a shape. */
export function sparklinePath(
	values: readonly number[],
	width: number,
	height: number,
): string | null {
	const known = values.filter(Number.isFinite);
	if (known.length < 2) return null;
	const count = Math.min(known.length, MAX_POINTS);
	const points = Array.from(
		{ length: count },
		(_, index) =>
			known[Math.round((index * (known.length - 1)) / (count - 1))] as number,
	);
	const low = Math.min(...points);
	const span = Math.max(...points) - low;
	return points
		.map((value, index) => {
			const x = PAD + (index * (width - 2 * PAD)) / (count - 1);
			const share = span === 0 ? 0.5 : (value - low) / span;
			const y = height - PAD - share * (height - 2 * PAD);
			return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
		})
		.join("");
}
