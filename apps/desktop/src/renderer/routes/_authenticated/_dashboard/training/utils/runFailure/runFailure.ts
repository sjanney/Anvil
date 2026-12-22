export interface RunFailure {
	cause:
		| "gpu-memory"
		| "missing-package"
		| "missing-file"
		| "killed"
		| "unknown";
	/** The output line that names the error. */
	line: string | null;
}

const ERROR_LINE =
	/\b\w*(?:Error|Exception)\b|out of memory|no such file|command not found|killed/i;
const SIGKILL_EXIT_CODE = 137;

const CAUSES: [RegExp, RunFailure["cause"]][] = [
	[
		/(?:CUDA|MPS).*out of memory|torch\S*OutOfMemoryError|OutOfMemoryError: (?:CUDA|MPS)/i,
		"gpu-memory",
	],
	[/ModuleNotFoundError|No module named/, "missing-package"],
	[/FileNotFoundError|No such file/i, "missing-file"],
];

/** What the output says about why a run failed. */
export function runFailure(
	logTail: string,
	exitCode: number | null,
): RunFailure {
	const lines = logTail
		.split("\n")
		.map((text) => text.trim())
		.filter(Boolean);
	const line = lines.findLast((text) => ERROR_LINE.test(text)) ?? null;
	const cause = line
		? CAUSES.find(([pattern]) => pattern.test(line))?.[1]
		: undefined;
	return {
		cause: cause ?? (exitCode === SIGKILL_EXIT_CODE ? "killed" : "unknown"),
		line: line ?? lines.at(-1) ?? null,
	};
}
