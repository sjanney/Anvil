import { expect, test } from "bun:test";
import { existsSync, mkdtempSync } from "node:fs";
import { chmod, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchResults, RefusedError } from "./results";
import { type Shell, sshShell, UnreachableError } from "./shell";

test.each([
	"../escape",
	"/etc/passwd",
	"checkpoints/../../escape",
	"work/out/../../../escape",
	"logs/a",
])("refuses the returned path %s", async (path) => {
	const root = mkdtempSync(join(tmpdir(), "anvil-pull-"));
	const shell: Shell = {
		run: async () => ({
			code: 0,
			stderr: "",
			stdout: Buffer.from(
				JSON.stringify([
					{ path: "checkpoints/ok", size: 1 },
					{ path, size: 1 },
				]),
			),
		}),
	};
	try {
		await expect(
			fetchResults({
				shell,
				agent: (command) => command,
				outputDir: root,
				freeBytes: null,
			}),
		).rejects.toThrow(RefusedError);
		expect(existsSync(join(root, "checkpoints"))).toBe(false);
		expect(existsSync(join(root, "remote"))).toBe(false);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("an unknown host key asks the person, and Anvil never accepts it", async () => {
	const root = mkdtempSync(join(tmpdir(), "anvil-ssh-"));
	const command = join(root, "ssh");
	await Bun.write(
		command,
		'#!/bin/sh\necho "$@" > "$0.args"\necho "Host key verification failed." >&2\nexit 255\n',
	);
	await chmod(command, 0o755);
	try {
		const error = await sshShell("me@box", { command })
			.run("true")
			.catch((failure) => failure);
		expect(error).toBeInstanceOf(UnreachableError);
		expect(error).toMatchObject({
			needsPerson: true,
			message: expect.stringContaining('Run "ssh me@box" once'),
		});
		const args = await Bun.file(`${command}.args`).text();
		expect(args).toContain("StrictHostKeyChecking=yes");
		expect(args).toContain("BatchMode=yes");
		expect(args).toContain("ForwardAgent=no");
		expect(args).toContain("-- me@box sh -c");
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
