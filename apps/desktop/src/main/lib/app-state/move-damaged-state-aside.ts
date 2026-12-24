import { readFile, rename } from "node:fs/promises";

/**
 * Renames a state file that is not JSON, so the app opens with the defaults.
 * The damaged file stays beside the new one.
 */
export async function moveDamagedStateAside(file: string): Promise<void> {
	const text = await readFile(file, "utf8").catch(() => null);
	if (text === null) return;
	try {
		JSON.parse(text);
	} catch {
		const aside = `${file}.damaged-${Date.now()}`;
		await rename(file, aside);
		console.warn("[app-state] Moved a damaged state file to", aside);
	}
}
