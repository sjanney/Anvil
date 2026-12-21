import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { command } from "../../../lib/command";
import { localRunClient, runOptions } from "../local";
import { createTrainingServer } from "./training-server";

export default command({
	description: "Serve local Anvil training tools over MCP stdio",
	options: { dataDir: runOptions.dataDir },
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) => {
		const server = createTrainingServer(() => localRunClient(options.dataDir));
		const closed = new Promise<void>((resolve) => {
			server.server.onclose = resolve;
			process.stdin.once("end", resolve);
		});
		await server.connect(new StdioServerTransport());
		await closed;
		return { data: null };
	},
});
