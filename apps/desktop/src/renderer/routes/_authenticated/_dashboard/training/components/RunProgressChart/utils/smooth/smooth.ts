/** Each side of a point counts this share of the curve. */
const REACH = 1 / 40;

/**
 * The average of each point and its neighbors. Both sides count the same, so
 * a falling curve does not lag behind. It starts and ends at the real values.
 */
export function smooth(values: number[]) {
	const reach = Math.max(2, Math.round(values.length * REACH));
	return values.map((_, at) => {
		const side = Math.min(reach, at, values.length - 1 - at);
		const near = values.slice(at - side, at + side + 1);
		return near.reduce((sum, value) => sum + value, 0) / near.length;
	});
}
