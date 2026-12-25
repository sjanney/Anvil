import { afterEach, beforeEach, expect, test } from "bun:test";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { getCursorHooksJsonContent } from "./agent-wrappers-cursor";
import { getGeminiSettingsJsonContent } from "./agent-wrappers-gemini";

let root: string;
const savedHome = process.env.HOME;

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), "anvil-hooks-"));
	process.env.HOME = root;
});

afterEach(() => {
	process.env.HOME = savedHome;
	rmSync(root, { recursive: true, force: true });
});

/** A copy of Anvil whose hook scripts print its name and their argument. */
function installCopy(name: string): string {
	const home = path.join(root, name, "desktop");
	mkdirSync(path.join(home, "hooks"), { recursive: true });
	for (const script of ["cursor-hook.sh", "gemini-hook.sh"]) {
		writeFileSync(
			path.join(home, "hooks", script),
			`#!/bin/bash\necho "${name} $1"\n`,
			{ mode: 0o755 },
		);
	}
	return home;
}

/** What each copy does to the shared settings file when it starts. */
function start(home: string) {
	const files = [
		[".cursor/hooks.json", "cursor-hook.sh", getCursorHooksJsonContent],
		[".gemini/settings.json", "gemini-hook.sh", getGeminiSettingsJsonContent],
	] as const;
	for (const [file, script, getContent] of files) {
		const target = path.join(root, file);
		mkdirSync(path.dirname(target), { recursive: true });
		if (!existsSync(target)) writeFileSync(target, "{}");
		writeFileSync(target, getContent(path.join(home, "hooks", script)) ?? "");
	}
}

const readHooks = (file: string) =>
	JSON.parse(readFileSync(path.join(root, file), "utf-8")).hooks;
const cursorCommands = (event: string): string[] =>
	readHooks(".cursor/hooks.json")[event].map(
		(entry: { command: string }) => entry.command,
	);
const geminiCommands = (event: string): string[] =>
	readHooks(".gemini/settings.json")[event].flatMap(
		(entry: { hooks: { command: string }[] }) =>
			entry.hooks.map((hook) => hook.command),
	);

function run([command, ...others]: string[], home?: string): string {
	expect(others).toEqual([]);
	const { exitCode, stdout } = Bun.spawnSync(["bash", "-c", command ?? ""], {
		env: {
			PATH: process.env.PATH ?? "",
			...(home ? { SUPERSET_HOME_DIR: home } : {}),
		},
		stdin: Buffer.from("{}"),
	});
	expect(exitCode).toBe(0);
	return stdout.toString().trim();
}

test("a second copy of Anvil leaves the first one's hooks working", () => {
	const first = installCopy("first");
	const second = installCopy("second");
	start(first);
	start(second);

	expect(run(cursorCommands("stop"), first)).toBe("first Stop");
	expect(run(cursorCommands("stop"), second)).toBe("second Stop");
	expect(run(geminiCommands("AfterAgent"), first)).toBe("first");

	rmSync(second, { recursive: true });
	expect(run(cursorCommands("stop"), first)).toBe("first Stop");
	expect(run(geminiCommands("AfterAgent"), first)).toBe("first");
});

test("outside Anvil, or after it is removed, the agents still get an answer", () => {
	const removed = installCopy("removed");
	start(removed);
	rmSync(removed, { recursive: true });

	for (const home of [undefined, removed]) {
		expect(run(cursorCommands("beforeShellExecution"), home)).toBe(
			'{"continue":true}',
		);
		expect(run(cursorCommands("stop"), home)).toBe("");
		expect(run(geminiCommands("AfterAgent"), home)).toBe("{}");
	}
});
