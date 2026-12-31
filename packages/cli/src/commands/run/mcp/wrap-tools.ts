import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

type Run = (...args: unknown[]) => unknown;

/** Changes how the tools run that the server registers from now on. */
export function wrapTools(
	server: McpServer,
	wrap: (name: string, run: Run) => Run,
) {
	const register = server.registerTool.bind(server) as (
		name: string,
		config: unknown,
		run: Run,
	) => unknown;
	server.registerTool = ((name: string, config: unknown, run: Run) =>
		register(name, config, wrap(name, run))) as McpServer["registerTool"];
	return server;
}
