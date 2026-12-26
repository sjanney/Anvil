import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const TIMEOUT_MS = 60_000;

/** `du` counts a folder with 100,000 small files much faster than Node, and a hard link once. */
async function diskUsage(path: string) {
	const { stdout } = await run("du", ["-sk", path], { timeout: TIMEOUT_MS });
	return Number.parseInt(stdout, 10) * 1024;
}

/** The space of what only the saved code of runs needs. A branch or a tag may need the rest. */
async function savedCodeBytes(repoPath: string) {
	const { stdout } = await run(
		"git",
		[
			"rev-list",
			"--objects",
			"--disk-usage",
			"--glob=refs/anvil/runs/*",
			"--not",
			"--branches",
			"--tags",
			"--remotes",
		],
		{ cwd: repoPath, timeout: TIMEOUT_MS },
	);
	return Number.parseInt(stdout, 10);
}

const orZero = (bytes: Promise<number>) =>
	bytes.then(
		(value) => (Number.isFinite(value) ? value : 0),
		() => 0,
	);

/** The disk space of workspaces, the largest first, and of the code that Anvil saved for runs. */
export async function readCodeSpace(
	workspaces: readonly { id: string; name: string; path: string }[],
	repoPaths: readonly string[],
) {
	const sizes = [];
	// One at a time: each one reads a whole folder, and training may need the disk.
	for (const { id, name, path } of workspaces)
		sizes.push({ id, name, bytes: await orZero(diskUsage(path)) });
	let savedCode = 0;
	for (const path of new Set(repoPaths))
		savedCode += await orZero(savedCodeBytes(path));
	return {
		workspacesBytes: sizes.reduce((sum, { bytes }) => sum + bytes, 0),
		workspaces: sizes
			.filter(({ bytes }) => bytes > 0)
			.sort((a, b) => b.bytes - a.bytes)
			.slice(0, 10),
		savedCodeBytes: savedCode,
	};
}
