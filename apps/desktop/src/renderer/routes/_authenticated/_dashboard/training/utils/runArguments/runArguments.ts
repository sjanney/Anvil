const FLAG = /^--?[a-z][\w.-]*/i;

/** The command line of a run as named settings. Values without a flag share one `null` entry. */
export function runArguments(
	args: readonly string[],
): ReadonlyMap<string | null, string> {
	const settings = new Map<string | null, string>();
	for (let index = 0; index < args.length; index++) {
		const arg = args[index] ?? "";
		if (!FLAG.test(arg)) {
			const loose = settings.get(null);
			settings.set(null, loose ? `${loose} ${arg}` : arg);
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
