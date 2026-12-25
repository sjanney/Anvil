import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readCode } from "./reproducibility";
import { listSavedFiles, previewSavedFiles } from "./saved-files";

let repo: string;
const git = (...args: string[]) => Bun.$`git ${args}`.cwd(repo).quiet();
const write = (file: string, text: string) =>
	writeFileSync(join(repo, file), text);

beforeEach(async () => {
	repo = mkdtempSync(join(tmpdir(), "anvil-saved-"));
	await git("init", "-q");
	await git("config", "user.name", "Test");
	await git("config", "user.email", "test@example.com");
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

async function save(cwd = repo) {
	const { snapshot } = await readCode(cwd, [], "run");
	if (!snapshot) throw new Error("No snapshot");
	return snapshot;
}

test("lists the new and changed files that a run saved, new ones first", async () => {
	write("a.py", "old");
	write("same.py", "same");
	await git("add", "-A");
	await git("commit", "-qm", "start");
	write("a.py", "newer");
	write("my rows\té.jsonl", "private");
	write(".env", "TOKEN=x");
	mkdirSync(join(repo, "sub"));
	const preview = await previewSavedFiles(repo);
	const snapshot = await save();
	write("later.py", "after the run");
	const expected = {
		files: [
			{ path: "my rows\té.jsonl", change: "new", sizeBytes: 7 },
			{ path: "a.py", change: "changed", sizeBytes: 5 },
		],
		total: 2,
		totalBytes: 12,
		committed: 1,
	};
	expect(preview).toEqual(expected as never);
	expect(await listSavedFiles(repo, snapshot)).toEqual(expected as never);
	expect(await listSavedFiles(join(repo, "sub"), snapshot)).toEqual(
		expected as never,
	);
});

test("every file is new in a repository without a commit", async () => {
	write("train.py", "code");
	expect(await listSavedFiles(repo, await save())).toEqual({
		files: [{ path: "train.py", change: "new", sizeBytes: 4 }],
		total: 1,
		totalBytes: 4,
		committed: 0,
	});
});

test("there is nothing to show for a folder without Git", async () => {
	const folder = mkdtempSync(join(tmpdir(), "anvil-plain-"));
	try {
		expect(await previewSavedFiles(folder)).toBeNull();
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
});
