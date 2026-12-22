import {
	constants,
	type Dirent,
	readdirSync,
	readFileSync,
	statSync,
} from "node:fs";
import { copyFile, mkdir, rename, rm } from "node:fs/promises";
import { join, relative } from "node:path";
import { saveTrainerHistory } from "./log-metrics";

const MAX_DEPTH = 3;
const MAX_FOLDERS = 2000;
const SKIPPED = /^(\.|node_modules$|venv$|__pycache__$|site-packages$)/;

export interface FoundCheckpoint {
	path: string;
	name: string;
	files: string[];
	bytes: number;
}

/** Hugging Face checkpoints that a script saved outside its run folder. */
export function findCheckpoints(root: string, since: number) {
	const found: FoundCheckpoint[] = [];
	const folders = [{ path: root, depth: 0 }];
	for (
		let index = 0;
		index < folders.length && index < MAX_FOLDERS;
		index += 1
	) {
		const { path, depth } = folders[index] as (typeof folders)[number];
		let entries: Dirent[];
		try {
			entries = readdirSync(path, { withFileTypes: true });
		} catch {
			continue;
		}
		if (depth < MAX_DEPTH)
			for (const entry of entries)
				if (entry.isDirectory() && !SKIPPED.test(entry.name))
					folders.push({ path: join(path, entry.name), depth: depth + 1 });
		const files = entries
			.filter((entry) => entry.isFile())
			.map(({ name }) => name);
		const weights = files.filter((name) => name.endsWith(".safetensors"));
		const isCheckpoint =
			weights.length > 0 &&
			(files.includes("config.json") || files.includes("adapter_config.json"));
		if (!isCheckpoint || depth === 0) continue;
		try {
			const stats = files.map((name) => statSync(join(path, name)));
			const written = Math.max(
				...weights.map((name) => statSync(join(path, name)).mtimeMs),
			);
			if (written < since) continue;
			found.push({
				path,
				name: relative(root, path).split("/").join("-"),
				files,
				bytes: stats.reduce((sum, { size }) => sum + size, 0),
			});
		} catch {
			// The script removed the folder.
		}
	}
	return found;
}

/**
 * Keeps the checkpoints with the run, because the next run often writes to the same folder.
 * The copies take no space on a disk that can clone files.
 */
export async function keepCheckpoints(
	runDir: string,
	found: FoundCheckpoint[],
	freeBytes: number | null,
) {
	const kept: string[] = [];
	let left = freeBytes ?? Number.POSITIVE_INFINITY;
	for (const { path, name, files, bytes } of found) {
		if (bytes > left) break;
		left -= bytes;
		const target = join(runDir, "checkpoints", name);
		const partial = join(runDir, "checkpoints", `.${name}`);
		try {
			await rm(partial, { recursive: true, force: true });
			await mkdir(partial, { recursive: true, mode: 0o700 });
			for (const file of files)
				await copyFile(
					join(path, file),
					join(partial, file),
					constants.COPYFILE_FICLONE,
				);
			await rename(partial, target);
			kept.push(name);
		} catch {
			await rm(partial, { recursive: true, force: true });
		}
	}
	const states = found.flatMap(({ path, files }) => {
		if (!files.includes("trainer_state.json")) return [];
		try {
			return [
				JSON.parse(readFileSync(join(path, "trainer_state.json"), "utf8")) as {
					global_step?: number;
					log_history?: unknown;
				},
			];
		} catch {
			return [];
		}
	});
	const newest = states.sort(
		(a, b) => (b.global_step ?? 0) - (a.global_step ?? 0),
	)[0];
	if (newest) saveTrainerHistory(runDir, newest.log_history);
	return kept;
}
