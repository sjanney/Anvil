import {
	constants,
	type Dirent,
	existsSync,
	readdirSync,
	readFileSync,
	statSync,
} from "node:fs";
import { copyFile, mkdir, rename, rm, stat, utimes } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { newestFirst, stepFromName } from "@anvil/core";
import { saveTrainerHistory } from "./log-metrics";

// Such as `outputs/2026-01-31/12-00-00/lightning_logs/version_0/checkpoints/last`.
const MAX_DEPTH = 7;
const MAX_FOLDERS = 2000;
// A `tmp-checkpoint-` folder is one that Trainer is still writing.
const SKIPPED =
	/^(\.|node_modules$|venv$|__pycache__$|site-packages$|tmp-checkpoint-)/;

export interface FoundCheckpoint {
	path: string;
	name: string;
	/** Paths inside the folder. */
	files: string[];
	bytes: number;
	/** When the script wrote the weights. */
	written: number;
	/** Links are not followed, so they are not copied. */
	links: number;
}

/** A checkpoint inside another one has its own entry, so no copy holds it. */
function isNestedCheckpoint(path: string, name: string) {
	if (stepFromName(name) === null) return false;
	try {
		return isCheckpointFolder(
			readdirSync(path, { withFileTypes: true })
				.filter((entry) => entry.isFile())
				.map((entry) => entry.name),
		);
	} catch {
		return false;
	}
}

function isCheckpointFolder(files: string[]) {
	return (
		files.some((name) => name.endsWith(".safetensors")) &&
		(files.includes("config.json") || files.includes("adapter_config.json"))
	);
}

/** Everything in a checkpoint folder, subfolders included. */
function listFiles(root: string) {
	const files: string[] = [];
	let links = 0;
	const folders = [""];
	for (const folder of folders) {
		for (const entry of readdirSync(join(root, folder), {
			withFileTypes: true,
		})) {
			const path = folder ? `${folder}/${entry.name}` : entry.name;
			if (entry.isFile()) files.push(path);
			else if (entry.isSymbolicLink()) links += 1;
			else if (
				entry.isDirectory() &&
				!isNestedCheckpoint(join(root, path), entry.name)
			)
				folders.push(path);
		}
	}
	return { files, links };
}

/** Hugging Face checkpoints that a script saved outside its run folder. */
export function findCheckpoints(
	root: string,
	since: number,
	until = Number.POSITIVE_INFINITY,
) {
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
		const names = entries
			.filter((entry) => entry.isFile())
			.map(({ name }) => name);
		if (depth === 0 || !isCheckpointFolder(names)) continue;
		try {
			const written = Math.max(
				...names
					.filter((name) => name.endsWith(".safetensors"))
					.map((name) => statSync(join(path, name)).mtimeMs),
			);
			if (written < since || written > until) continue;
			const { files, links } = listFiles(path);
			found.push({
				path,
				name: relative(root, path).split("/").join("-"),
				files,
				links,
				written,
				bytes: files.reduce(
					(sum, file) => sum + statSync(join(path, file)).size,
					0,
				),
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
	// The newest first, so that they are the ones kept on a full disk.
	for (const { path, name, files, bytes, written } of newestFirst(
		found.map((entry) => ({ ...entry, updatedAt: entry.written })),
	)) {
		const target = join(runDir, "checkpoints", name);
		if (existsSync(target)) {
			// Never write over it. It counts only if it is a copy of this one.
			if (isCopy(path, target, files)) kept.push(name);
			continue;
		}
		if (bytes > left) continue;
		left -= bytes;
		const partial = join(runDir, "checkpoints", `.${name}`);
		try {
			await rm(partial, { recursive: true, force: true });
			await mkdir(partial, { recursive: true, mode: 0o700 });
			for (const file of files) {
				const copy = join(partial, file);
				await mkdir(dirname(copy), { recursive: true, mode: 0o700 });
				await copyFile(join(path, file), copy, constants.COPYFILE_FICLONE);
				await keepTime(join(path, file), copy);
			}
			const time = new Date(written);
			await utimes(partial, time, time);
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

function isCopy(source: string, target: string, files: string[]) {
	const read = (folder: string, file: string) =>
		statSync(join(folder, file), { throwIfNoEntry: false });
	return files.every((file) => {
		const [from, to] = [read(source, file), read(target, file)];
		return (
			from?.size === to?.size && from?.mtime.getTime() === to?.mtime.getTime()
		);
	});
}

/** A list of checkpoints shows when the script wrote them, not when Anvil copied them. */
async function keepTime(source: string, copy: string) {
	const { atime, mtime } = await stat(source);
	await utimes(copy, atime, mtime);
}
