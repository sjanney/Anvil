const UNITS = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte"] as const;

/** The size in the largest unit that keeps it at 1 or more. */
export function scaleBytes(bytes: number): {
	value: number;
	unit: (typeof UNITS)[number];
} {
	let value = bytes;
	let index = 0;
	while (value >= 1000 && index < UNITS.length - 1) {
		value /= 1000;
		index++;
	}
	return { value, unit: UNITS[index] ?? "byte" };
}
