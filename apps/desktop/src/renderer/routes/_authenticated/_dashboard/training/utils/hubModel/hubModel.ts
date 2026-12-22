const LICENSES = new Map([
	["mit", "MIT"],
	["apache-2.0", "Apache 2.0"],
	["gemma", "Gemma"],
	["cc-by-4.0", "CC BY 4.0"],
	["cc-by-nc-4.0", "CC BY-NC 4.0"],
	["openrail", "OpenRAIL"],
]);

/** The license as its owner writes it. Null when the repository only says "other". */
export function licenseLabel(
	license: string | null | undefined,
): string | null {
	if (!license || license === "other" || license === "unknown") return null;
	const llama = /^llama(\d.*)$/.exec(license);
	return llama ? `Llama ${llama[1]}` : (LICENSES.get(license) ?? license);
}

/** Bytes the weights take in 16-bit precision, before any training overhead. */
export function loadedBytes(parameters: number): number {
	return parameters * 2;
}

/** What the weights take in memory: 16-bit, or less when the files are quantized. */
export function weightBytes({
	parameters,
	fileBytes,
}: {
	parameters?: number | null;
	fileBytes?: number | null;
}): number | null {
	if (!parameters) return null;
	return Math.min(
		loadedBytes(parameters),
		fileBytes ?? Number.POSITIVE_INFINITY,
	);
}

/** The name without its owner. */
export const shortName = (id: string) => id.slice(id.indexOf("/") + 1);
