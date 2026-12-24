import { afterEach, expect, test } from "bun:test";
import { buildV2TerminalEnv } from "./env";

const local = process.env.ANVIL_LOCAL;
afterEach(() => {
	if (local === undefined) delete process.env.ANVIL_LOCAL;
	else process.env.ANVIL_LOCAL = local;
});

test("a terminal names the copy of Anvil that opened it, not one it inherited", () => {
	process.env.ANVIL_LOCAL = "1";
	const env = buildV2TerminalEnv({
		baseEnv: {
			HOME: "/home/me",
			ANVIL_LOCAL_DATA_DIR: "/home/me/.anvil/local",
		},
		shell: "/bin/bash",
		supersetHomeDir: "/tmp/copy/desktop",
		organizationId: "org-1",
		cwd: "/project",
		terminalId: "term-1",
		workspaceId: "ws-1",
		workspacePath: "/project",
		rootPath: "/project",
		supersetEnv: "production",
	});
	expect(env.ANVIL_LOCAL_DATA_DIR).toBe("/tmp/copy");
});
