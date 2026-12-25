import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readCode } from "./reproducibility";

const execute = promisify(execFile);
const MAX_FILES = 500;

export interface SavedFiles {
	/** Files that a run saved and that its commit does not have in this form. */
	files: { path: string; change: "new" | "changed"; sizeBytes: number }[];
	/** Counts every file, also the ones that `files` leaves out. */
	total: number;
	totalBytes: number;
	/** Files that are the same in the commit of the run. */
	committed: number;
}

async function git(cwd: string, args: string[]) {
	const { stdout } = await execute("git", args, {
		cwd,
		timeout: 20_000,
		maxBuffer: 32 * 1024 * 1024,
	});
	return stdout;
}

/** Reads each file of a tree with its Git object and size. */
async function readTree(cwd: string, tree: string) {
	const output = await git(cwd, [
		"ls-tree",
		"-r",
		"-l",
		"-z",
		"--full-tree",
		tree,
	]);
	return new Map(
		output
			.split("\0")
			.filter(Boolean)
			.map((entry) => {
				const tab = entry.indexOf("\t");
				const [mode, , object, size] = entry.slice(0, tab).split(/\s+/);
				return [
					entry.slice(tab + 1),
					{ id: `${mode} ${object}`, sizeBytes: Number(size) || 0 },
				];
			}),
	);
}

/** What a run of this checkout would save. Null if Anvil would save nothing. */
export async function previewSavedFiles(
	cwd: string,
): Promise<SavedFiles | null> {
	const { tree, commit } = await readCode(cwd, []);
	return tree ? compareTrees(cwd, tree, commit) : null;
}

export async function listSavedFiles(
	cwd: string,
	snapshot: string,
): Promise<SavedFiles> {
	const [, parent] = (
		await git(cwd, ["rev-list", "--parents", "-n", "1", snapshot])
	)
		.trim()
		.split(" ");
	return compareTrees(cwd, snapshot, parent ?? null);
}

async function compareTrees(
	cwd: string,
	tree: string,
	commit: string | null,
): Promise<SavedFiles> {
	const [saved, committed] = await Promise.all([
		readTree(cwd, tree),
		commit ? readTree(cwd, commit) : new Map<string, { id: string }>(),
	]);
	const files = [...saved].flatMap(([path, { id, sizeBytes }]) => {
		const before = committed.get(path);
		if (before?.id === id) return [];
		const change = before ? ("changed" as const) : ("new" as const);
		return [{ path, change, sizeBytes }];
	});
	// New files first: nobody chose to put them in Git.
	files.sort(
		(a, b) =>
			Number(a.change === "changed") - Number(b.change === "changed") ||
			a.path.localeCompare(b.path),
	);
	return {
		files: files.slice(0, MAX_FILES),
		total: files.length,
		totalBytes: files.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0),
		committed: saved.size - files.length,
	};
}
