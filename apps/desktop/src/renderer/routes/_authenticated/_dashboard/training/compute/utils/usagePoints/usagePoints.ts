export interface UsagePoint {
	at: number;
	/** Percent. */
	usage: number | null;
	/** Percent of the memory of the GPU. */
	memory: number | null;
}

const MAX_GAP_MS = 150_000;

/** The points of a usage chart. A long time without readings stays empty. */
export function usagePoints(
	samples: readonly {
		at: number;
		utilization: number | null;
		usedMiB: number | null;
	}[],
	totalBytes: number | null,
): UsagePoint[] {
	const totalMiB = totalBytes ? totalBytes / 1024 ** 2 : null;
	return samples.flatMap(({ at, utilization, usedMiB }, index) => {
		const point = {
			at,
			usage: utilization,
			memory:
				usedMiB !== null && totalMiB
					? Math.min(100, (usedMiB / totalMiB) * 100)
					: null,
		};
		const before = samples[index - 1]?.at;
		return before !== undefined && at - before > MAX_GAP_MS
			? [{ at: before + 1, usage: null, memory: null }, point]
			: [point];
	});
}
