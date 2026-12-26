import { homedir } from "node:os";
import { basename } from "node:path";
import { SOURCE_FILE } from "./reproducibility";

const MAX_FILE_BYTES = 1024 * 1024;
const KNOWN_KEYS =
	/\b(?:hf_[A-Za-z0-9]{30,}|sk-[\w-]{20,}|rpa_[A-Z0-9]{30,}|gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{40,}|AKIA[0-9A-Z]{16}|AIza[\w-]{35}|xox[abprs]-[\w-]{10,})|-----BEGIN [A-Z ]*PRIVATE KEY-----/;
// A digit tells a key from the name of a variable or a special token.
const ASSIGNED_KEY =
	/(?:api_?key|secret|token|password)\w*["']?\s*[:=]\s*["']?(?=[A-Za-z0-9+/_=-]*\d)[A-Za-z0-9+/_=-]{20,}/i;
const PRIVATE_SETTINGS =
	/(^|[._-])(secret|credential|password|token)s?[._-].*(toml|ya?ml|cfg|ini)$/i;
const SECRET_FLAG = /(key|token|secret|password)$/i;
export const REMOVED = "[removed]";

export type LeftOutReason = "not-code" | "maybe-secret" | "large";

/** Why a file of the project stays out of a folder that another person gets. */
export function leftOutReason(
	path: string,
	content: Buffer,
): LeftOutReason | null {
	// A notebook keeps its output, which can show training rows.
	if (!SOURCE_FILE.test(path) || path.endsWith(".ipynb")) return "not-code";
	if (content.length > MAX_FILE_BYTES) return "large";
	const text = content.toString("latin1");
	return PRIVATE_SETTINGS.test(basename(path)) ||
		KNOWN_KEYS.test(text) ||
		ASSIGNED_KEY.test(text)
		? "maybe-secret"
		: null;
}

/** Hides the values of options such as `--hf-token`. */
export function shareableArgs(args: readonly string[]) {
	return args.map((argument, index) => {
		const [name = "", ...value] = argument.split("=");
		if (name.startsWith("-") && SECRET_FLAG.test(name) && value.length > 0)
			return `${name}=${REMOVED}`;
		const before = args[index - 1] ?? "";
		return before.startsWith("-") &&
			SECRET_FLAG.test(before) &&
			!argument.startsWith("-")
			? REMOVED
			: argument;
	});
}

/** Takes known keys and the folders of this computer out of a text. */
export function shareableText(text: string, projectPaths: readonly string[]) {
	const withoutKeys = text.replace(
		new RegExp(`(?:${KNOWN_KEYS.source})[\\w-]*`, "g"),
		REMOVED,
	);
	return projectPaths
		.reduce(
			(result, path) => result.replaceAll(`${path}/`, "").replaceAll(path, "."),
			withoutKeys,
		)
		.replaceAll(homedir(), "~");
}
