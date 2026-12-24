import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CLIError } from "@superset/cli-framework";
import { shortenArgs } from "../brief";

export function structured<T extends Record<string, unknown>>(
	data: T,
	{ full = false } = {},
) {
	const result = full ? data : shortenArgs(data);
	return {
		content: [{ type: "text" as const, text: JSON.stringify(result) }],
		structuredContent: result,
	};
}

/** MCP sends only the message of an error, and the way out is in its suggestion. */
export function withSuggestions(server: McpServer) {
	const register = server.registerTool.bind(server) as (
		name: string,
		config: unknown,
		run: (...args: unknown[]) => unknown,
	) => unknown;
	server.registerTool = ((
		name: string,
		config: unknown,
		run: (...args: unknown[]) => unknown,
	) =>
		register(name, config, async (...args) => {
			try {
				return await run(...args);
			} catch (error) {
				if (error instanceof CLIError && error.suggestion)
					throw new Error(`${error.message}\n${error.suggestion}`);
				throw error;
			}
		})) as McpServer["registerTool"];
	return server;
}
