const NUMBER = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?`;
const NAME = String.raw`[A-Za-z_µ][\w.µ/-]*`;
/** `METRIC name=value`, the form that many agent loops print. */
const METRIC_LINE = new RegExp(
	`^\\s*METRIC\\s+(${NAME})\\s*=\\s*(${NUMBER})\\s*$`,
);
/** A line with only a name and a number, such as `val_bpb:          0.997900`. */
const VALUE_LINE = new RegExp(`^\\s*(${NAME})\\s*[:=]\\s*(${NUMBER})\\s*$`);

/**
 * The numbers that a command printed, one name and value on each line. When a
 * name is printed more than once, the last value counts.
 */
export function readOutputMetrics(output: string): Record<string, number> {
	const metrics = new Map<string, number>();
	for (const line of output.split(/\r?\n|\r/)) {
		const [, name, text] =
			METRIC_LINE.exec(line) ?? VALUE_LINE.exec(line) ?? [];
		const value = Number(text);
		if (name && Number.isFinite(value)) metrics.set(name, value);
	}
	return Object.fromEntries(metrics);
}
