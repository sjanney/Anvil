import { afterEach, beforeEach, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readCodeSpace } from "./code-space";
import { readCode } from "./reproducibility";

let root: string;
beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "anvil-code-space-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("lists workspaces by size, without one whose folder is gone", async () => {
	for (const [name, size] of [
		["small", 1_000],
		["large", 500_000],
	] as const) {
		mkdirSync(join(root, name));
		writeFileSync(join(root, name, "file"), randomBytes(size));
	}
	const { workspaces, workspacesBytes } = await readCodeSpace(
		["small", "gone", "large"].map((name) => ({
			id: name,
			name,
			path: join(root, name),
		})),
		[],
	);
	expect(workspaces.map(({ id }) => id)).toEqual(["large", "small"]);
	expect(workspacesBytes).toBeGreaterThanOrEqual(501_000);
});

test("counts only the code that nothing but a run keeps", async () => {
	const git = (...args: string[]) =>
		execFileSync(
			"git",
			["-c", "user.name=Test", "-c", "user.email=test@localhost", ...args],
			{ cwd: root },
		);
	git("init", "-q");
	writeFileSync(join(root, "committed.py"), randomBytes(200_000));
	git("add", "-A");
	git("commit", "-qm", "first");
	const read = async () => (await readCodeSpace([], [root])).savedCodeBytes;
	expect(await read()).toBe(0);

	writeFileSync(join(root, "changed.py"), randomBytes(50_000));
	await readCode(root, [], "run");
	const bytes = await read();
	expect(bytes).toBeGreaterThan(50_000);
	expect(bytes).toBeLessThan(100_000);
});
