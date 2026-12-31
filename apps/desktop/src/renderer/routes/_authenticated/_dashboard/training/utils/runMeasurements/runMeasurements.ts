import { GIB } from "@anvil/core";

const P95_LATENCY = /^(?=.*p95)(?=.*latency).*_ms$/i;
const TOKENS_PER_SECOND = /^(output_)?tokens_per_sec(ond)?$/i;
const STEPS_PER_MINUTE = /^steps_per_minute$/i;
const PEAK_MEMORY = /^peak.*(?:mem|vram).*_([gm]i?b)$/i;
const BYTES: Record<string, number> = {
	gb: 1e9,
	gib: GIB,
	mb: 1e6,
	mib: 1024 ** 2,
};

/** The speed and memory that a run measured. Null for what it did not measure. */
export function runMeasurements(
	metrics: Record<string, number> | null | undefined,
) {
	const entries = Object.entries(metrics ?? {});
	const value = (pattern: RegExp) =>
		entries.find(([key]) => pattern.test(key))?.[1] ?? null;
	const peak = entries
		.map(([key, amount]) => {
			const unit = PEAK_MEMORY.exec(key)?.[1]?.toLowerCase();
			return unit ? amount * (BYTES[unit] ?? 1) : null;
		})
		.find((bytes) => bytes !== null);
	return {
		p95LatencyMs: value(P95_LATENCY),
		tokensPerSecond: value(TOKENS_PER_SECOND),
		peakMemoryBytes: peak ?? null,
		stepsPerMinute: value(STEPS_PER_MINUTE),
	};
}
