import {
	lstat,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rm,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import { extractSnapshot } from "./reproducibility";
import {
	type ResultRecord,
	requirements,
	resultCard,
	resultJson,
} from "./result-card";
import { type LeftOutReason, leftOutReason, shareableText } from "./share-safe";

/** Its own name, because scripts write in the same folder. */
export const RESULT_FOLDER = "anvil-result";
const MAX_CODE_BYTES = 20 * 1024 * 1024;

interface ResultFile {
	path: string;
	content: string | Buffer;
}

export interface ResultPlan {
	files: { path: string; bytes: number }[];
	/** Files of the saved code that are not in the folder. */
	leftOut: { path: string; reason: LeftOutReason }[];
	hasCode: boolean;
}

/** What the folder would hold. Writes nothing. */
export async function collectResult(
	record: Omit<ResultRecord, "hasCode" | "missing">,
	source: { cwd: string; snapshot: string } | null,
	projectPaths: readonly string[],
): Promise<{ contents: ResultFile[]; plan: ResultPlan }> {
	const code = source && (await readSharedCode(source).catch(() => null));
	const full = {
		...record,
		hasCode: !!code,
		missing: (code?.leftOut ?? [])
			.map(({ path }) => path)
			.filter((path) =>
				record.spec.args.some((argument) => argument.includes(basename(path))),
			),
	};
	const safe = (text: string) => shareableText(text, projectPaths);
	const packages = requirements(full);
	const contents: ResultFile[] = [
		{ path: "README.md", content: safe(resultCard(full)) },
		{
			path: "result.json",
			content: safe(`${JSON.stringify(resultJson(full), null, "\t")}\n`),
		},
		...(packages ? [{ path: "requirements.txt", content: packages }] : []),
		...(record.samples.length > 0
			? [
					{
						path: "metrics.jsonl",
						content: record.samples
							.map(
								({ step, values }) =>
									`${JSON.stringify({ step, ...values })}\n`,
							)
							.join(""),
					},
				]
			: []),
		...(code?.files ?? []),
	];
	return {
		contents,
		plan: {
			files: contents.map(({ path, content }) => ({
				path,
				bytes: Buffer.byteLength(content),
			})),
			leftOut: code?.leftOut ?? [],
			hasCode: !!code,
		},
	};
}

export async function writeResult(folder: string, contents: ResultFile[]) {
	await rm(folder, { recursive: true, force: true });
	for (const { path, content } of contents) {
		const file = join(folder, path);
		await mkdir(dirname(file), { recursive: true });
		await writeFile(file, content);
	}
}

async function readSharedCode({
	cwd,
	snapshot,
}: {
	cwd: string;
	snapshot: string;
}) {
	const scratch = await mkdtemp(join(tmpdir(), "anvil-result-"));
	try {
		const root = await extractSnapshot(cwd, snapshot, scratch);
		const files: ResultFile[] = [];
		const leftOut: ResultPlan["leftOut"] = [];
		const entries = await readdir(root, {
			recursive: true,
			withFileTypes: true,
		});
		let bytes = 0;
		for (const entry of entries) {
			if (entry.isDirectory()) continue;
			const file = join(entry.parentPath, entry.name);
			const path = relative(root, file);
			// A link can point out of the project.
			const content = (await lstat(file)).isFile() && (await readFile(file));
			const reason = content ? leftOutReason(path, content) : "not-code";
			if (reason || !content) {
				leftOut.push({ path, reason: reason ?? "not-code" });
				continue;
			}
			bytes += content.length;
			if (bytes > MAX_CODE_BYTES) leftOut.push({ path, reason: "large" });
			else files.push({ path: `code/${path}`, content });
		}
		const byPath = (a: { path: string }, b: { path: string }) =>
			a.path.localeCompare(b.path);
		return { files: files.sort(byPath), leftOut: leftOut.sort(byPath) };
	} finally {
		await rm(scratch, { recursive: true, force: true });
	}
}
