import type { RunMetricSample } from "@anvil/core";

type Samples = readonly RunMetricSample[];
interface CurvePoint {
	step: number;
	[run: `run${number}`]: number;
}

/** One row for each step, with the value of run N under `runN`. */
export function curvePoints(
	series: readonly Samples[],
	metric: string,
	fromStep = 0,
): CurvePoint[] {
	const steps = new Map<number, CurvePoint>();
	for (const [index, samples] of series.entries())
		for (const { step, values } of samples) {
			const value = values[metric];
			if (value === undefined || step < fromStep) continue;
			const at = steps.get(step) ?? { step };
			at[`run${index}` as const] = value;
			steps.set(step, at);
		}
	return [...steps.values()].sort((a, b) => a.step - b.step);
}

/** Runs log at different steps, so this takes the closest value. */
export function valueNear(
	samples: Samples,
	metric: string,
	step: number,
): number | null {
	let closest: { distance: number; value: number } | null = null;
	for (const { step: at, values } of samples) {
		const value = values[metric];
		const distance = Math.abs(at - step);
		if (value !== undefined && (!closest || distance < closest.distance))
			closest = { distance, value };
	}
	return closest?.value ?? null;
}
