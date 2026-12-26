import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import {
	lstat,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rm,
	writeFile,
} from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { type RunSpec, runMetricsSchema, runSpecSchema } from "@anvil/core";
import { z } from "zod";
import { git } from "./reproducibility";
import { leftOutReason, REMOVED } from "./share-safe";
import { TrainingError } from "./training-error";

const MAX_RESULT_BYTES = 5 * 1024 * 1024;
const MAX_CODE_BYTES = 20 * 1024 * 1024;
const MAX_CODE_FILES = 5000;
/** The dialog shows the code. A larger file must be read in the folder. */
const MAX_SHOWN_BYTES = 200 * 1024;
const MAX_SHOWN_TOTAL = 2 * 1024 * 1024;

const versioned = z
	.object({ id: z.string(), revision: z.string().nullable() })
	.or(z.string())
	.nullish();

const resultSchema = z.object({
	version: z.literal(1),
	id: z.string().max(100),
	name: runSpecSchema.shape.name,
	status: z.string().max(40),
	recipe: z.enum(["linear-regression", "project-script", "lora"]).optional(),
	command: runSpecSchema.shape.command,
	args: runSpecSchema.shape.args,
	seed: runSpecSchema.shape.seed.nullable(),
	gpus: z.number().int().min(0).max(16).default(0),
	model: versioned,
	dataset: versioned,
	missing: z.array(z.string()).max(MAX_CODE_FILES).default([]),
	data: z
		.array(
			z.object({
				path: z.string().min(1),
				kind: z.enum(["content", "metadata", "missing"]),
				hash: z.string().nullable(),
				bytes: z.number(),
			}),
		)
		.max(100)
		.default([]),
	environment: z
		.object({
			python: z.string(),
			platform: z.string(),
			packages: z.record(z.string(), z.string()),
		})
		.nullable()
		.default(null),
	metrics: runMetricsSchema.nullable().default(null),
});

export type SharedRecord = z.output<typeof resultSchema>;

export interface SharedResult {
	record: SharedRecord;
	files: { path: string; content: Buffer }[];
	/** Files that Anvil never exports, so somebody else put them there. */
	ignored: string[];
	/** Changes with every byte that the run would use. */
	digest: string;
}

const refuse = (message: string) =>
	new TrainingError("PRECONDITION_FAILED", message);

/** Reads a folder that another person made. Runs nothing, and follows no links. */
export async function readSharedResult(folder: string): Promise<SharedResult> {
	const file = join(folder, "result.json");
	const info = await lstat(file).catch(() => null);
	if (!info?.isFile())
		throw refuse(
			"This folder has no result.json. Choose a folder that Anvil exported.",
		);
	if (info.size > MAX_RESULT_BYTES)
		throw refuse("The result.json of this folder is too large.");
	const text = await readFile(file, "utf8");
	let record: SharedRecord;
	try {
		record = resultSchema.parse(JSON.parse(text));
	} catch {
		throw refuse(
			"Anvil cannot read the result.json of this folder. A newer Anvil may have made it, or it was changed.",
		);
	}
	const { files, ignored } = await readCodeFolder(join(folder, "code"));
	const hash = createHash("sha256").update(text);
	for (const { path, content } of files)
		hash.update(`\0${path}\0${content.length}\0`).update(content);
	return { record, files, ignored, digest: hash.digest("hex") };
}

async function readCodeFolder(root: string) {
	const files: SharedResult["files"] = [];
	const ignored: string[] = [];
	const info = await lstat(root).catch(() => null);
	if (!info?.isDirectory()) return { files, ignored };
	const entries = await readdir(root, { recursive: true, withFileTypes: true });
	let bytes = 0;
	for (const entry of entries) {
		if (entry.isDirectory()) continue;
		const file = join(entry.parentPath, entry.name);
		const path = relative(root, file).split(sep).join("/");
		const size = entry.isFile() ? (await lstat(file)).size : null;
		const isUsable =
			size !== null &&
			size <= MAX_CODE_BYTES &&
			// A control character could hide what the list shows.
			!/\p{Cc}/u.test(path) &&
			!path.split("/").some((part) => part.toLowerCase() === ".git");
		const content = isUsable ? await readFile(file) : null;
		if (!content || leftOutReason(path, content)) {
			ignored.push(path);
			continue;
		}
		bytes += content.length;
		if (bytes > MAX_CODE_BYTES || files.length >= MAX_CODE_FILES)
			throw refuse("The code of this folder is too large.");
		files.push({ path, content });
	}
	const byPath = (a: { path: string }, b: { path: string }) =>
		a.path < b.path ? -1 : 1;
	return { files: files.sort(byPath), ignored: ignored.sort() };
}

/** The code as text, up to what a dialog can show. */
export function shownCode(files: SharedResult["files"]) {
	let total = 0;
	return files.map(({ path, content }) => {
		const fits =
			content.length <= MAX_SHOWN_BYTES &&
			total + content.length <= MAX_SHOWN_TOTAL;
		if (fits) total += content.length;
		return {
			path,
			bytes: content.length,
			text: fits ? content.toString("utf8") : null,
		};
	});
}

/** The command for this computer, with the data files that are here. */
export function localSpec(
	record: SharedRecord,
	{
		projectPath,
		python,
		gpus,
	}: { projectPath: string; python: string; gpus: number },
) {
	const names = new Set([
		...record.data
			.filter(({ kind }) => kind !== "missing")
			.map(({ path }) => path),
		...record.missing,
	]);
	const found = new Map<string, string>();
	const missing: string[] = [];
	for (const name of names) {
		const path = resolve(projectPath, name.replace(/^~(?=\/)/, homedir()));
		if (existsSync(path)) found.set(name, path);
		else missing.push(name);
	}
	// The run gets its own copy of the code, so it needs full paths to the data.
	const args = record.args.map((argument) => {
		const [, option = "", value = argument] =
			/^(--?[\w-]+=)(.*)$/s.exec(argument) ?? [];
		const path = found.get(value.replace(/^\.\//, ""));
		return path ? option + path : argument;
	});
	const gpuCount = Math.min(record.gpus, gpus);
	const spec: RunSpec = runSpecSchema.parse({
		version: 1,
		name: record.name,
		command: localCommand(record.command, projectPath, python),
		args,
		seed: record.seed ?? undefined,
		gpuCount: gpuCount || undefined,
		data: [...found.values()].slice(0, 16),
	});
	return {
		spec,
		found,
		missing,
		hasRemovedKey: record.args.some((argument) => argument.includes(REMOVED)),
	};
}

function localCommand(command: string, projectPath: string, python: string) {
	if (!command.includes("/")) return command;
	const isElsewhere =
		isAbsolute(command) || /^~|(^|\/)\.\.(\/|$)/.test(command);
	if (!isElsewhere && existsSync(resolve(projectPath, command))) return command;
	const name = basename(command);
	return /^python[\d.]*$/.test(name) ? python : name;
}

/** Saves the shared code as a commit that no branch has. */
export async function saveSharedCode(
	cwd: string,
	files: SharedResult["files"],
	runId: string,
) {
	const scratch = await mkdtemp(join(tmpdir(), "anvil-shared-"));
	try {
		const env = {
			GIT_INDEX_FILE: join(scratch, "index"),
			GIT_AUTHOR_NAME: "Anvil",
			GIT_AUTHOR_EMAIL: "anvil@localhost",
			GIT_COMMITTER_NAME: "Anvil",
			GIT_COMMITTER_EMAIL: "anvil@localhost",
		};
		// A project can be a folder of a repository.
		const prefix = (await git(cwd, ["rev-parse", "--show-prefix"])).trim();
		const paths = files.map((_, index) => join(scratch, "files", `${index}`));
		await mkdir(join(scratch, "files"));
		for (const [index, { content }] of files.entries())
			await writeFile(paths[index] as string, content);
		// Without filters, the content cannot start a program of this repository.
		const ids = (
			await git(
				cwd,
				["hash-object", "-w", "--no-filters", "--stdin-paths"],
				env,
				paths.map((path) => `${path}\n`).join(""),
			)
		)
			.split("\n")
			.filter(Boolean);
		await git(
			cwd,
			["update-index", "-z", "--index-info"],
			env,
			files
				.map(({ path }, index) => `100644 ${ids[index]}\t${prefix}${path}\0`)
				.join(""),
		);
		const tree = (await git(cwd, ["write-tree"], env)).trim();
		const snapshot = (
			await git(
				cwd,
				["commit-tree", tree, "-m", `Shared code of Anvil run ${runId}`],
				env,
			)
		).trim();
		await git(cwd, ["update-ref", `refs/anvil/runs/${runId}`, snapshot]);
		return { tree, snapshot };
	} catch {
		throw refuse(
			"Anvil could not save the shared code. The project must be a Git repository.",
		);
	} finally {
		await rm(scratch, { recursive: true, force: true });
	}
}
