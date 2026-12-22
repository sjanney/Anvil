/** A difference this small, as a share of the best value, can come from the seed alone. */
const CLOSE_SHARE = 0.01;

export function isCloseResult(best: number, other: number): boolean {
	return Math.abs(best - other) <= Math.abs(best) * CLOSE_SHARE;
}
