import { expect, test } from "bun:test";
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import {
	diffSnapshots,
	fingerprintData,
	readCode,
	readEnvironment,
} from "./reproducibility";

test("a snapshot keeps uncommitted code but no environment file or index change", async () => {
	const repo = mkdtempSync(join(tmpdir(), "anvil-snapshot-"));
	const git = (...args: string[]) =>
		Bun.$`git ${args}`.cwd(repo).quiet().text();
	try {
		await git("init", "-q");
		writeFileSync(join(repo, "train.py"), "one");
		writeFileSync(join(repo, ".env"), "TOKEN=secret");
		const status = await git("status", "--porcelain");
		const code = await readCode(repo, [], "run");
		expect(code).toMatchObject({ commit: null, dirty: true });
		expect(code.snapshot).not.toBeNull();
		expect(
			await git("ls-tree", "-r", "--name-only", "refs/anvil/runs/run"),
		).toBe("train.py\n");
		expect(await git("status", "--porcelain")).toBe(status);
		mkdirSync(join(repo, "lib", "__pycache__"), { recursive: true });
		writeFileSync(join(repo, "lib", "__pycache__", "a.pyc"), "cache");
		expect((await readCode(repo, [])).tree).toBe(code.tree);
		writeFileSync(join(repo, "train.py"), "two");
		expect((await readCode(repo, [])).tree).not.toBe(code.tree);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test("a data fingerprint follows the content", async () => {
	const root = mkdtempSync(join(tmpdir(), "anvil-data-"));
	try {
		writeFileSync(join(root, "a.txt"), "one");
		const [before] = await fingerprintData(["a.txt"], root);
		writeFileSync(join(root, "a.txt"), "two");
		const [after, missing] = await fingerprintData(["a.txt", "b.txt"], root);
		expect(before).toMatchObject({ kind: "content", bytes: 3 });
		expect(after?.hash).not.toBe(before?.hash);
		expect(missing).toMatchObject({ kind: "missing", hash: null });
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("files that a script writes do not make the code different", async () => {
	const repo = mkdtempSync(join(tmpdir(), "anvil-code-"));
	try {
		await Bun.$`git init -q`.cwd(repo).quiet();
		writeFileSync(join(repo, "train.py"), "one");
		const before = await readCode(repo, []);
		mkdirSync(join(repo, "out"));
		writeFileSync(join(repo, "out", "results.json"), "{}");
		const after = await readCode(repo, []);
		expect(after.tree).not.toBe(before.tree);
		expect(after.code).toBe(before.code);
		const named = await readCode(repo, ["--config=out/results.json"]);
		expect(named.code).not.toBe(before.code);
		writeFileSync(join(repo, "model.py"), "new");
		expect((await readCode(repo, [])).code).not.toBe(before.code);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test("a snapshot diff shows uncommitted changes, whatever the Git settings", async () => {
	const repo = mkdtempSync(join(tmpdir(), "anvil-diff-"));
	try {
		await Bun.$`git init -q && git config diff.noprefix true && git config color.ui always`
			.cwd(repo)
			.quiet();
		writeFileSync(join(repo, "train.py"), "lr = 1\n");
		const before = (await readCode(repo, [], "a")).snapshot ?? "";
		writeFileSync(join(repo, "train.py"), "lr = 2\n");
		const after = (await readCode(repo, [], "b")).snapshot ?? "";
		expect(await diffSnapshots(repo, before, before)).toBe("");
		expect(await diffSnapshots(repo, before, after)).toContain(
			"--- a/train.py\n+++ b/train.py\n@@ -1 +1 @@\n-lr = 1\n+lr = 2",
		);
		writeFileSync(join(repo, "big.py"), "x = 1\n".repeat(200_000));
		const large = (await readCode(repo, [], "c")).snapshot ?? "";
		expect(await diffSnapshots(repo, after, large)).toBeNull();
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test("a launcher records the packages of the Python that it uses", async () => {
	const root = mkdtempSync(join(tmpdir(), "anvil-env-"));
	const path = process.env.PATH;
	try {
		const script = (name: string, body: string) => {
			writeFileSync(join(root, name), `#!/bin/sh\n${body}\n`);
			chmodSync(join(root, name), 0o755);
		};
		const answer = `echo '{"python":"3.1.0","platform":"p","packages":{}}'`;
		script("torchrun", "exit 1");
		script("accelerate", "exit 1");
		script("python3", answer);
		script("uv", `echo ${join(root, "python3")}`);
		for (const launcher of ["torchrun", "accelerate", "uv"])
			expect(await readEnvironment(`./${launcher}`, root)).toMatchObject({
				python: "3.1.0",
			});
		process.env.PATH = `${root}${delimiter}${path}`;
		expect((await readEnvironment("bash", root))?.python).toBe("3.1.0");
		expect(await readEnvironment("./train.sh", root)).toBeNull();
	} finally {
		process.env.PATH = path;
		rmSync(root, { recursive: true, force: true });
	}
});
