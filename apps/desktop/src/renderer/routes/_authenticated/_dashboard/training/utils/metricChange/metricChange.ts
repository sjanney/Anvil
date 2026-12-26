import { metricDirection } from "../bestRunByMetric";
import { isShare } from "../runMetrics";

/** How a result differs from an earlier one, and if that is an improvement. */
export function metricChange(key: string, value: number, before: number) {
	const change = value - before;
	return {
		change,
		isBetter:
			change !== 0 &&
			metricDirection(key) === (change < 0 ? "lower" : "higher"),
		format: {
			...(isShare(key) && { style: "percent" as const }),
			signDisplay: "exceptZero" as const,
			maximumSignificantDigits: 2,
		},
	};
}
