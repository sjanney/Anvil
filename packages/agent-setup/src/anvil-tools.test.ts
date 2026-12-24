import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCodexWrapperExecLine } from "./agent-wrappers-claude-codex-opencode";
import { anvilToolServers, claudeAnvilToolsBlock } from "./anvil-tools";

const originalHome = process.env.SUPERSET_HOME_DIR;
let dir: string;
let anvil: string;

/** An app home with a quote and a space, as a user's folder can have. */
beforeEach(() => {
	dir = join(
		realpathSync(mkdtempSync(join(tmpdir(), "anvil-tools-"))),
		"o'k d",
	);
	process.env.SUPERSET_HOME_DIR = dir;
	anvil = join(dir, "bin", "anvil");
	mkdirSync(join(dir, "bin"), { recursive: true });
	executable(anvil, "exit 0");
	executable(join(dir, "agent"), 'printf "%s\\n" "$@"');
});

afterEach(() => {
	if (originalHome === undefined) delete process.env.SUPERSET_HOME_DIR;
	else process.env.SUPERSET_HOME_DIR = originalHome;
	rmSync(join(dir, ".."), { recursive: true, force: true });
});

function executable(file: string, body: string) {
	writeFileSync(file, `#!/bin/bash\n${body}\n`);
	chmodSync(file, 0o755);
}

function run(script: string, args: string[], inAnvil = true) {
	const result = Bun.spawnSync(["bash", "-c", script, "agent", ...args], {
		env: {
			PATH: "/usr/bin:/bin",
			HOME: dir,
			REAL_BIN: join(dir, "agent"),
			...(inAnvil ? { ANVIL_LOCAL_DATA_DIR: "/data" } : {}),
		},
	});
	return result.stdout.toString().split("\n").filter(Boolean);
}

const claude = (args: string[], inAnvil?: boolean) =>
	run(
		`_superset_claude_args=()\n${claudeAnvilToolsBlock()}\nexec "$REAL_BIN" "\${_superset_claude_args[@]}" "$@"`,
		args,
		inAnvil,
	);
const codex = (args: string[], inAnvil?: boolean) =>
	run(buildCodexWrapperExecLine(join(dir, "no-notify")), args, inAnvil);

describe("Claude in a terminal", () => {
	test("gets Anvil's tools before its own arguments", () => {
		for (const args of [[], ["fix the bug"], ["--model", "opus"]]) {
			const [tools = "", ...rest] = claude(args);
			expect(JSON.parse(tools.replace("--mcp-config=", ""))).toEqual({
				mcpServers: {
					anvil: { type: "stdio", command: anvil, args: ["run", "mcp"] },
				},
			});
			expect(rest).toEqual(args);
		}
	});

	test("runs as usual for a subcommand, a strict config, or outside Anvil", () => {
		expect(claude(["update"])).toEqual(["update"]);
		expect(claude(["--strict-mcp-config"])).toEqual(["--strict-mcp-config"]);
		expect(claude(["fix the bug"], false)).toEqual(["fix the bug"]);
	});
});

test("Codex in a terminal gets the tools and the variables they need", () => {
	const args = codex(["resume"]);
	expect(args).toContain(`mcp_servers.anvil.command=${JSON.stringify(anvil)}`);
	const names = args.find((arg) => arg.includes(".env_vars="));
	expect(names).toContain("ANVIL_LOCAL_DATA_DIR");
	expect(names).toContain("SUPERSET_TERMINAL_ID");
	expect(args.at(-1)).toBe("resume");
	expect(codex([], false).join(" ")).not.toContain("mcp_servers");
});

test("a chat gets the tools with the agent to wake, and none outside Anvil", () => {
	expect(
		anvilToolServers({
			ANVIL_LOCAL_DATA_DIR: "/data",
			SUPERSET_TERMINAL_ID: "chat-1",
			ANTHROPIC_API_KEY: "secret",
		}),
	).toEqual([
		{
			name: "anvil",
			command: anvil,
			args: ["run", "mcp"],
			env: [
				{ name: "ANVIL_LOCAL_DATA_DIR", value: "/data" },
				{ name: "SUPERSET_TERMINAL_ID", value: "chat-1" },
			],
		},
	]);
	expect(anvilToolServers({})).toEqual([]);
});
