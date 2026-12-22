import { hashString } from "../../../utils/hashString";

const FLAG = /^--?[a-z][\w.-]*/i;

const MAX_VALUE = 200;

/** Built-in recipes pass whole scripts and data. A short mark still shows if two of them differ. */
function shorten(value: string) {
	return value.length > MAX_VALUE
		? `#${hashString(value).toString(16).padStart(8, "0")}`
		: value;
}

/** The command line of a run as named settings. Values without a flag share one `null` entry. */
export function runArguments(
	args: readonly string[],
): ReadonlyMap<string | null, string> {
	const settings = new Map<string | null, string>();
	for (let index = 0; index < args.length; index++) {
		const arg = args[index] ?? "";
		// Python's unbuffered output is not a setting.
		if (arg === "-u") continue;
		if (arg === "-c") {
			settings.set(arg, shorten(args[index + 1] ?? ""));
			index++;
			continue;
		}
		if (!FLAG.test(arg)) {
			const loose = settings.get(null);
			const value = shorten(arg);
			settings.set(null, loose ? `${loose} ${value}` : value);
			continue;
		}
		const equals = arg.indexOf("=");
		if (equals > 0) {
			settings.set(arg.slice(0, equals), arg.slice(equals + 1));
			continue;
		}
		const next = args[index + 1];
		if (arg.startsWith("--") && next !== undefined && !FLAG.test(next)) {
			settings.set(arg, next);
			index++;
		} else {
			settings.set(arg, "");
		}
	}
	return settings;
}
