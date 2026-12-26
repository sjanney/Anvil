import { afterEach, beforeEach, expect, test } from "bun:test";
import {
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { extractSnapshot } from "./reproducibility";
import {
	localSpec,
	readSharedResult,
	type SharedRecord,
	saveSharedCode,
} from "./shared-result";

let folder: string;
beforeEach(() => {
	folder = mkdtempSync(join(tmpdir(), "anvil-shared-test-"));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const result = {
	version: 1,
	id: "run",
	name: "Shared",
	status: "succeeded",
	command: "python3",
	args: ["train.py"],
	seed: null,
};
const write = (path: string, content: string) => {
	mkdirSync(join(folder, path, ".."), { recursive: true });
	writeFileSync(join(folder, path), content);
};

test("reads the code, and leaves out links and files that Anvil never exports", async () => {
	write("result.json", JSON.stringify(result));
	write("code/src/train.py", "code");
	write("code/.gitattributes", "* filter=x");
	write("code/.git/hooks/run.py", "bad");
	symlinkSync("/etc/passwd", join(folder, "code/link.py"));
	const { files, ignored, record } = await readSharedResult(folder);
	expect(files.map(({ path }) => path)).toEqual(["src/train.py"]);
	expect(ignored).toEqual([".git/hooks/run.py", ".gitattributes", "link.py"]);
	// A folder of an older Anvil has no GPU count and no missing files.
	expect(record).toMatchObject({ gpus: 0, missing: [] });
});

test("says when a folder is not a result", async () => {
	await expect(readSharedResult(folder)).rejects.toThrow("no result.json");
	write("result.json", JSON.stringify({ ...result, version: 2 }));
	await expect(readSharedResult(folder)).rejects.toThrow("cannot read");
});

test("makes the command fit this computer", () => {
	mkdirSync(join(folder, "data"));
	writeFileSync(join(folder, "data/a.jsonl"), "{}");
	const fit = (change: Partial<SharedRecord>) =>
		localSpec(
			{
				...result,
				version: 1,
				gpus: 2,
				missing: [],
				data: [],
				environment: null,
				metrics: null,
				model: null,
				dataset: null,
				...change,
			},
			{ projectPath: folder, python: "/my/python", gpus: 1 },
		);
	const { spec, missing } = fit({
		command: "~/their/.venv/bin/python3.12",
		args: ["./data/a.jsonl", "--data=data/a.jsonl", "--x=data/b.jsonl", "a=b"],
		missing: ["data/a.jsonl", "data/b.jsonl"],
	});
	const here = join(folder, "data/a.jsonl");
	expect(spec).toMatchObject({
		command: "/my/python",
		args: [here, `--data=${here}`, "--x=data/b.jsonl", "a=b"],
		gpuCount: 1,
	});
	expect(missing).toEqual(["data/b.jsonl"]);
	expect(fit({ command: `${homedir()}/bin/torchrun` }).spec.command).toBe(
		"torchrun",
	);
	expect(fit({ args: ["--token=[removed]"] }).hasRemovedKey).toBe(true);
});

test("saves the code for a project that is a folder of a repository", async () => {
	await Bun.$`git init -q && mkdir -p app out`.cwd(folder).quiet();
	const app = join(folder, "app");
	const { snapshot } = await saveSharedCode(
		app,
		[{ path: "src/a b.py", content: Buffer.from("x\r\n") }],
		"run",
	);
	const source = await extractSnapshot(app, snapshot, join(folder, "out"));
	expect(await Bun.file(join(source, "src/a b.py")).text()).toBe("x\r\n");
	expect(await Bun.$`git status --porcelain -- .`.cwd(app).text()).toBe("");
});

test("a result without code still gets an empty folder to run in", async () => {
	await Bun.$`git init -q && mkdir out`.cwd(folder).quiet();
	const { snapshot } = await saveSharedCode(folder, [], "run");
	await extractSnapshot(folder, snapshot, join(folder, "out"));
});
