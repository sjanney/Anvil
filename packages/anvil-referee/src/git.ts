import { execFile } from "node:child_process";
import {
	copyFileSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, normalize, sep } from "node:path";

/** Hooks of the repository are its code. A copy for an audit runs none of them. */
const NO_HOOKS = ["-c", "core.hooksPath=/dev/null"];

export function git(
	cwd: string,
	args: string[],
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
	return new Promise((resolve) => {
		execFile(
			"git",
			[...NO_HOOKS, ...args],
			{ cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
			(error, stdout, stderr) =>
				resolve({ ok: !error, stdout: stdout.trim(), stderr: stderr.trim() }),
		);
	});
}

export async function repositoryRoot(cwd: string) {
	const { ok, stdout } = await git(cwd, ["rev-parse", "--show-toplevel"]);
	return ok ? stdout : null;
}

/** Where git keeps its own files. The audit keeps its progress there, out of the checkout. */
export async function gitDirectory(root: string) {
	const { stdout } = await git(root, ["rev-parse", "--git-common-dir"]);
	return isAbsolute(stdout) ? stdout : join(root, stdout);
}

export async function resolveCommit(root: string, commit: string) {
	// `--end-of-options` keeps any text from becoming an option.
	const { ok, stdout } = await git(root, [
		"rev-parse",
		"--verify",
		"--quiet",
		"--end-of-options",
		`${commit}^{commit}`,
	]);
	return ok ? stdout : null;
}

/** A temporary copy of one commit, outside the checkout. Its branch and files are not touched. */
export async function addWorktree(root: string, sha: string) {
	const directory = mkdtempSync(join(tmpdir(), "anvil-audit-"));
	const result = await git(root, [
		"worktree",
		"add",
		"--detach",
		"--quiet",
		directory,
		sha,
	]);
	if (!result.ok) {
		rmSync(directory, { recursive: true, force: true });
		throw new Error(
			`git could not check out ${sha.slice(0, 7)}: ${result.stderr}`,
		);
	}
	return directory;
}

/** Back to the commit, with nothing that a run wrote. */
export async function resetWorktree(directory: string) {
	await git(directory, ["reset", "--hard", "--quiet"]);
	await git(directory, ["clean", "-ffdxq"]);
}

export async function removeWorktree(root: string, directory: string) {
	await git(root, ["worktree", "remove", "--force", directory]);
	rmSync(directory, { recursive: true, force: true });
	await git(root, ["worktree", "prune"]);
}

/** A path inside the repository, such as `data` or `.auto/measure.sh`. */
export function checkRelativePath(path: string) {
	const clean = normalize(path);
	if (isAbsolute(clean) || clean === ".." || clean.startsWith(`..${sep}`))
		throw new Error(`${path} must be a path inside the repository.`);
	return clean;
}

/** Makes files that git does not keep, such as data, appear in a copy. */
export function bringFiles(
	root: string,
	directory: string,
	{ links, copies }: { links: readonly string[]; copies: readonly string[] },
) {
	for (const [path, isLink] of [
		...links.map((path) => [path, true] as const),
		...copies.map((path) => [path, false] as const),
	]) {
		const source = join(root, path);
		const target = join(directory, path);
		if (!existsSync(source))
			throw new Error(`${path} is not in the checkout, so it cannot be used.`);
		if (existsSync(target) || isSymlink(target)) continue;
		mkdirSync(dirname(target), { recursive: true });
		if (isLink) symlinkSync(realpathSync(source), target);
		else copyFileSync(source, target);
	}
}

function isSymlink(path: string) {
	try {
		return lstatSync(path).isSymbolicLink();
	} catch {
		return false;
	}
}

/** Files at the top of the checkout that git does not keep. A run may need one. */
export async function filesGitDoesNotKeep(root: string) {
	const { stdout } = await git(root, [
		"ls-files",
		"--others",
		"--directory",
		"--no-empty-directory",
	]);
	const ignored = (
		await git(root, [
			"ls-files",
			"--others",
			"--ignored",
			"--exclude-standard",
			"--directory",
		])
	).stdout;
	const top = new Set(
		`${stdout}\n${ignored}`
			.split("\n")
			.map((path) => path.split("/")[0] ?? "")
			.filter((name) => name && name !== ".git"),
	);
	return [...top].sort();
}
