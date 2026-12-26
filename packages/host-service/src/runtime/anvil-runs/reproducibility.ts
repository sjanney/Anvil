import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync } from "node:fs";
import {
	copyFile,
	lstat,
	mkdir,
	mkdtemp,
	readdir,
	rm,
	stat,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import {
	basename,
	delimiter,
	dirname,
	join,
	relative,
	resolve,
} from "node:path";
import { promisify } from "node:util";
import type {
	DataFingerprint,
	RunEnvironment,
	RunSpec,
	SharedOrigin,
} from "@anvil/core";

const execute = promisify(execFile);
const MAX_SNAPSHOT_BYTES = 100 * 1024 * 1024;
const MAX_SNAPSHOT_FILES = 5000;
const MAX_PATCH_LENGTH = 1024 * 1024;
const MAX_HASHED_BYTES = 1024 ** 3;
const MAX_DATA_FILES = 20_000;
// Secrets, and files that tools write during a run, are not code.
const CODE_PATHS = [
	":/",
	...[
		".env",
		".env.*",
		".DS_Store",
		"__pycache__/**",
		".ipynb_checkpoints/**",
		".venv/**",
		"venv/**",
		"node_modules/**",
	].map((pattern) => `:(exclude,top,glob)**/${pattern}`),
];

// An untracked file of another type is usually something that a script wrote.
export const SOURCE_FILE =
	/\.(py|pyi|pyx|ipynb|sh|bash|r|jl|lua|c|cc|cpp|h|hpp|cu|cuda|rs|go|js|ts|toml|ya?ml|cfg|ini|gin|jinja2?)$|(^|\/)(Makefile|Dockerfile|requirements[^/]*\.txt)$/i;

export async function git(
	cwd: string,
	args: string[],
	env?: Record<string, string>,
	input?: string,
) {
	const result = execute("git", args, {
		cwd,
		env: { ...process.env, ...env },
		timeout: 20_000,
		maxBuffer: 32 * 1024 * 1024,
	});
	if (input !== undefined) result.child.stdin?.end(input);
	return (await result).stdout;
}

export interface CodeState {
	commit: string | null;
	dirty: boolean | null;
	tree: string | null;
	code: string | null;
	snapshot: string | null;
}

/**
 * Reads the exact code in a checkout, uncommitted and untracked files included,
 * and never touches its index. With `runId`, keeps it under refs/anvil/runs.
 * Environment files stay out, because Git objects outlive the file.
 * `args` names files that count as code whatever their type.
 */
export async function readCode(
	cwd: string,
	args: readonly string[],
	runId?: string,
): Promise<CodeState> {
	const state: CodeState = {
		commit: null,
		dirty: null,
		tree: null,
		code: null,
		snapshot: null,
	};
	let scratch: string | undefined;
	try {
		state.commit = await git(cwd, ["rev-parse", "--verify", "HEAD"]).then(
			(head) => head.trim(),
			() => null,
		);
		state.dirty =
			(await git(cwd, ["status", "--porcelain", "--untracked-files=normal"]))
				.length > 0;
		if (!(await changesAreSmall(cwd))) return state;
		scratch = await mkdtemp(join(tmpdir(), "anvil-index-"));
		const env = {
			GIT_INDEX_FILE: join(scratch, "index"),
			GIT_AUTHOR_NAME: "Anvil",
			GIT_AUTHOR_EMAIL: "anvil@localhost",
			GIT_COMMITTER_NAME: "Anvil",
			GIT_COMMITTER_EMAIL: "anvil@localhost",
		};
		const index = (await git(cwd, ["rev-parse", "--git-path", "index"])).trim();
		await copyFile(resolve(cwd, index), env.GIT_INDEX_FILE).catch(() => {});
		await git(cwd, ["add", "-A", "--", ...CODE_PATHS], env);
		state.tree = (await git(cwd, ["write-tree"], env)).trim();
		if (runId) {
			const parent = state.commit ? ["-p", state.commit] : [];
			const message = `Anvil run ${runId}`;
			const commit = (
				await git(
					cwd,
					["commit-tree", state.tree, ...parent, "-m", message],
					env,
				)
			).trim();
			await git(cwd, ["update-ref", `refs/anvil/runs/${runId}`, commit]);
			state.snapshot = commit;
		}
		const root = (await git(cwd, ["rev-parse", "--show-toplevel"])).trim();
		const untracked = await git(root, [
			"ls-files",
			"-z",
			"--others",
			"--exclude-standard",
			"--",
			...CODE_PATHS,
		]);
		const written = untracked
			.split("\0")
			.filter(
				(file) =>
					file &&
					!SOURCE_FILE.test(file) &&
					!args.some((argument) => argument.includes(basename(file))),
			);
		if (written.length > 0)
			await git(
				root,
				["update-index", "-z", "--force-remove", "--stdin"],
				env,
				`${written.join("\0")}\0`,
			);
		state.code = (await git(cwd, ["write-tree"], env)).trim();
	} catch {
		// Not a Git checkout, or Git refused: the run still works without a snapshot.
	} finally {
		if (scratch) await rm(scratch, { recursive: true, force: true });
	}
	return state;
}

async function changesAreSmall(cwd: string) {
	const root = (await git(cwd, ["rev-parse", "--show-toplevel"])).trim();
	const output = await git(root, [
		"ls-files",
		"-z",
		"--modified",
		"--others",
		"--exclude-standard",
		"--",
		...CODE_PATHS,
	]);
	const files = output.split("\0").filter(Boolean);
	if (files.length > MAX_SNAPSHOT_FILES) return false;
	let bytes = 0;
	for (const file of files) {
		bytes += await lstat(join(root, file)).then(
			({ size }) => size,
			() => 0,
		);
		if (bytes > MAX_SNAPSHOT_BYTES) return false;
	}
	return true;
}

/** Lets another run keep the same snapshot after the first run is deleted. */
export async function shareSnapshot(
	cwd: string,
	snapshot: string,
	runId: string,
) {
	await git(cwd, ["update-ref", `refs/anvil/runs/${runId}`, snapshot]);
}

export async function deleteSnapshot(cwd: string, runId: string) {
	await git(cwd, ["update-ref", "-d", `refs/anvil/runs/${runId}`]).catch(
		() => {},
	);
}

/** The patch from one snapshot to another. Null when it is too large to show. */
export async function diffSnapshots(
	repoPath: string,
	before: string,
	after: string,
): Promise<string | null> {
	const patch = await git(repoPath, [
		"-c",
		"core.quotePath=false",
		"diff-tree",
		"-r",
		"-p",
		"-M",
		"--no-color",
		"--no-ext-diff",
		"--no-textconv",
		"--src-prefix=a/",
		"--dst-prefix=b/",
		"--end-of-options",
		before,
		after,
	]).catch((error: NodeJS.ErrnoException) => {
		if (error.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") return null;
		throw error;
	});
	return patch !== null && patch.length > MAX_PATCH_LENGTH ? null : patch;
}

export async function extractSnapshot(
	repoPath: string,
	snapshot: string,
	runDir: string,
) {
	const source = join(runDir, "source");
	const archive = join(runDir, "source.tar");
	await mkdir(source, { recursive: true, mode: 0o700 });
	try {
		await git(repoPath, [
			"archive",
			"--format=tar",
			`--output=${archive}`,
			snapshot,
		]);
		await execute("tar", ["-xf", archive, "-C", source], { timeout: 60_000 });
	} finally {
		await rm(archive, { force: true });
	}
	return source;
}

const describePython = `
import importlib.metadata, json, platform
packages = {d.metadata["Name"]: d.version for d in importlib.metadata.distributions() if d.metadata["Name"]}
print(json.dumps({"python": platform.python_version(), "platform": platform.platform(), "packages": packages}))
`.trim();

/** The Python that a launcher runs the training with. Null when Anvil cannot tell. */
async function launcherPython(command: string, cwd: string) {
	const name = basename(command);
	if (/^python[\d.]*$/.test(name)) return command;
	// A shell script usually starts the Python on PATH.
	if (/^(ba|z)?sh$/.test(name)) return "python3";
	if (name === "uv") {
		const { stdout } = await execute(command, ["python", "find"], {
			cwd,
			timeout: 15_000,
		});
		return stdout.trim();
	}
	if (name !== "torchrun" && name !== "accelerate") return null;
	const folders = command.includes("/")
		? [dirname(resolve(cwd, command))]
		: (process.env.PATH ?? "").split(delimiter);
	const folder = folders.find((entry) => existsSync(join(entry, name)));
	if (!folder) return null;
	// The launcher sits beside the Python of its environment.
	return (
		["python3", "python"]
			.map((python) => join(folder, python))
			.find((path) => existsSync(path)) ?? null
	);
}

/** Null for other commands: another interpreter would be a guess. */
export async function readEnvironment(
	command: string,
	cwd: string,
): Promise<RunEnvironment | null> {
	try {
		const python = await launcherPython(command, cwd);
		if (!python) return null;
		const { stdout } = await execute(python, ["-c", describePython], {
			cwd,
			timeout: 15_000,
			maxBuffer: 4 * 1024 * 1024,
		});
		return JSON.parse(stdout) as RunEnvironment;
	} catch {
		return null;
	}
}

/** Makes a repeat or a resume use the model and data versions of the earlier run. */
export function pinnedRevisions(
	outputRoot: string,
	earlierRunId: string | null | undefined,
	shared?: SharedOrigin,
) {
	let pinned =
		shared?.model || shared?.dataset
			? JSON.stringify({ model: shared.model, dataset: shared.dataset })
			: "";
	try {
		if (earlierRunId) {
			const { model, dataset } = JSON.parse(
				readFileSync(
					join(outputRoot, earlierRunId, "data_report.json"),
					"utf8",
				),
			);
			pinned = JSON.stringify({ model, dataset });
		}
	} catch {
		// Only the built-in recipe writes the report.
	}
	return { ANVIL_PINNED_REVISIONS: pinned };
}

export function fingerprintData(paths: readonly string[], cwd: string) {
	return Promise.all(paths.map((path) => fingerprint(path, cwd)));
}

async function fingerprint(
	path: string,
	cwd: string,
): Promise<DataFingerprint> {
	const root = resolve(cwd, path);
	try {
		const files = await listFiles(root);
		const bytes = files.reduce((sum, { size }) => sum + size, 0);
		const kind = bytes > MAX_HASHED_BYTES ? "metadata" : "content";
		const hash = createHash("sha256");
		for (const file of files) {
			hash.update(`${relative(root, file.path)}\0${file.size}\0`);
			if (kind === "metadata") hash.update(String(file.mtimeMs));
			else
				for await (const chunk of createReadStream(file.path))
					hash.update(chunk);
		}
		return { path, kind, hash: hash.digest("hex"), bytes };
	} catch {
		return { path, kind: "missing", hash: null, bytes: 0 };
	}
}

async function listFiles(root: string) {
	const info = await stat(root);
	const names = info.isDirectory()
		? (await readdir(root, { recursive: true, withFileTypes: true }))
				.filter((entry) => entry.isFile())
				.map((entry) => join(entry.parentPath, entry.name))
				.sort()
		: [root];
	if (names.length > MAX_DATA_FILES) throw new Error("Too many data files");
	const files = [];
	for (const path of names) {
		const { size, mtimeMs } = await stat(path);
		files.push({ path, size, mtimeMs });
	}
	return files;
}

export interface RunDifferences {
	/** Null when Anvil has nothing recorded to compare with. */
	code: boolean | null;
	packages: { name: string; was: string | null; now: string | null }[] | null;
	data: string[] | null;
}

export async function findDifferences(
	spec: RunSpec,
	recorded: {
		tree?: string | null;
		code?: string | null;
		environment?: RunEnvironment | null;
		data?: DataFingerprint[];
	},
	cwd: string,
): Promise<RunDifferences> {
	const [code, environment, data] = await Promise.all([
		readCode(cwd, spec.args),
		readEnvironment(spec.command, cwd),
		fingerprintData(spec.data ?? [], cwd),
	]);
	const was = recorded.environment;
	const [codeWas, codeNow] = recorded.code
		? [recorded.code, code.code]
		: [recorded.tree, code.tree];
	return {
		code: codeWas && codeNow ? codeWas !== codeNow : null,
		packages:
			was && environment
				? [
						{ name: "python", was: was.python, now: environment.python },
						...[
							...new Set([
								...Object.keys(was.packages),
								...Object.keys(environment.packages),
							]),
						].map((name) => ({
							name,
							was: was.packages[name] ?? null,
							now: environment.packages[name] ?? null,
						})),
					].filter((entry) => entry.was !== entry.now)
				: null,
		data: recorded.data
			? data
					.filter(
						({ path, hash }) =>
							recorded.data?.find((item) => item.path === path)?.hash !== hash,
					)
					.map(({ path }) => path)
			: null,
	};
}
