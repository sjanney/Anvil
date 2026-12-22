const MINUTE_MS = 60_000;
const HOURS_FROM_MINUTES = 100;

/** A length of time as a value and its number format. */
export function runTime(ms: number): [number, Intl.NumberFormatOptions] {
	const minutes = ms / MINUTE_MS;
	return minutes < HOURS_FROM_MINUTES
		? [
				Math.max(1, Math.round(minutes)),
				{ style: "unit", unit: "minute", unitDisplay: "short" },
			]
		: [
				minutes / 60,
				{
					style: "unit",
					unit: "hour",
					unitDisplay: "short",
					maximumFractionDigits: 1,
				},
			];
}
