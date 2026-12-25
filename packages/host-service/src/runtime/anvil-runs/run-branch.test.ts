import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readCode } from "./reproducibility";
import { createRunBranch } from "./run-branch";

let repo: string;
const git = async (...args: string[]) =>
	(await Bun.$`git ${args}`.cwd(repo).quiet()).stdout.toString().trim();
const write = (file: string, text: string) =>
	writeFileSync(join(repo, file), text);

beforeEach(async () => {
	repo = mkdtempSync(join(tmpdir(), "anvil-branch-"));
	await git("init", "-q", "-b", "main");
	await git("config", "user.name", "Test");
	await git("config", "user.email", "test@example.com");
	write("train.py", "old\n");
	await git("add", "-A");
	await git("commit", "-qm", "start");
});

afterEach(() => rmSync(repo, { recursive: true, force: true }));

async function save(args: string[] = []) {
	const { snapshot } = await readCode(repo, args, "run");
	if (!snapshot) throw new Error("No snapshot");
	return {
		id: "0a1b2c3d-rest",
		name: "Rank 32, lower LR!",
		args,
		snapshot,
		notes: ["It won."],
	};
}

test("a branch holds the code of the run, without its data, and leaves the checkout alone", async () => {
	write("train.py", "new\n");
	write("model.py", "layer\n");
	write("rows.jsonl", "private\n");
	write("prompts.txt", "used\n");
	const run = await save(["train.py", "--prompts=prompts.txt"]);
	write("train.py", "later\n");
	const status = await git("status", "--porcelain");

	const { branch, leftOut } = await createRunBranch(repo, run);

	expect(branch).toBe("anvil/rank-32-lower-lr-0a1b2c3d");
	expect(leftOut).toEqual(["rows.jsonl"]);
	expect(await git("diff", "--name-only", "main", branch)).toBe(
		"model.py\nprompts.txt\ntrain.py",
	);
	expect(await git("show", `${branch}:train.py`)).toBe("new");
	expect(await git("log", "-1", "--format=%an|%B", branch)).toBe(
		"Test|Rank 32, lower LR!\n\nIt won.\n\nAnvil run 0a1b2c3d-rest",
	);
	expect(await git("branch", "--show-current")).toBe("main");
	expect(await git("status", "--porcelain")).toBe(status);
});

test("a run of committed code gets a branch at that commit", async () => {
	const { commit } = await createRunBranch(repo, await save());
	expect(commit).toBe(await git("rev-parse", "main"));
});

test("a branch that exists is never replaced", async () => {
	const run = await save();
	const { branch } = await createRunBranch(repo, run);
	write("train.py", "new\n");
	await expect(createRunBranch(repo, await save())).rejects.toThrow();
	expect(await git("rev-parse", branch)).toBe(await git("rev-parse", "main"));
});
