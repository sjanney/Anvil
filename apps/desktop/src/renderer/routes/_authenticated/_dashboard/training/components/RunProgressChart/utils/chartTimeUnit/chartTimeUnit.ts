/** One unit for the whole axis, so that its numbers stay small. */
export function chartTimeUnit(longestSeconds: number) {
	if (longestSeconds >= 2 * 3600) return { unit: "hour", seconds: 3600 };
	if (longestSeconds >= 2 * 60) return { unit: "minute", seconds: 60 };
	return { unit: "second", seconds: 1 };
}
