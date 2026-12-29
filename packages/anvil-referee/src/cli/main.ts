#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { boolean, run } from "@superset/cli-framework/runtime";
import { createServer, SERVER_VERSION } from "../mcp/server";
import { auditCommand } from "./audit-command";

const hasArguments = process.argv.length > 2;
if (!hasArguments && !process.stdin.isTTY) {
	// An agent starts the package without arguments and speaks MCP over stdin.
	await createServer().connect(new StdioServerTransport());
} else {
	if (!hasArguments) process.argv.push("--help");
	await run({
		name: "anvil-referee",
		version: SERVER_VERSION,
		tree: {
			commands: [{ path: ["audit"], command: auditCommand }],
			groups: [],
		},
		globals: {
			json: boolean().desc("Output as JSON (auto-on under CI/agent envs)"),
		},
		help: {
			tagline: "Check whether the results of an agent loop are real.",
			docsUrl: "https://github.com/sjanney/Anvil/blob/main/docs/anvil/audit.md",
			tip: "An agent can use it too. Add it as an MCP server: claude mcp add anvil-referee -- npx -y anvil-referee",
			examples: [
				{
					cmd: "npx anvil-referee audit results.tsv --dry-run",
					desc: "Show the plan and run nothing",
				},
				{
					cmd: "npx anvil-referee audit results.tsv --report audit.md",
					desc: "Ask, rerun the kept results, and write a report",
				},
			],
		},
	});
}
