import { runSpecSchema } from "@anvil/core";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { string } from "@superset/cli-framework";
import { z } from "zod";
import { command } from "../../../lib/command";
import { localRunClient } from "../local";
import { resolveRunTarget } from "../target";

export default command({
	description: "Serve local Anvil training tools over MCP stdio",
	options: {
		dataDir: string().desc(
			"Anvil local data directory used by the desktop launcher",
		),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) => {
		const server = new McpServer({ name: "anvil-training", version: "1.0.0" });
		server.registerTool(
			"run_launch",
			{
				description:
					"Propose a local training run from an inline spec. The run is queued only after approval in Anvil.",
				inputSchema: { spec: runSpecSchema, project: z.string().optional() },
			},
			async ({ spec, project }) => {
				const client = localRunClient(options.dataDir);
				const target = await resolveRunTarget(client, project);
				const proposal = await client.anvilRuns.propose.mutate({
					...target,
					spec,
				});
				return {
					content: [{ type: "text", text: `anvilProposalId=${proposal.id}` }],
					structuredContent: proposal,
				};
			},
		);
		const host = () => localRunClient(options.dataDir);

		server.registerTool(
			"run_list",
			{ description: "List training runs on this host.", inputSchema: {} },
			async () => structured({ runs: await host().anvilRuns.list.query() }),
		);
		server.registerTool(
			"run_get",
			{
				description:
					"Get a training run with its metrics, checkpoints, and recent output.",
				inputSchema: { id: z.uuid() },
			},
			async ({ id }) =>
				structured({ run: await host().anvilRuns.get.query({ id }) }),
		);
		server.registerTool(
			"checkpoints_list",
			{
				description: "List the checkpoints saved by a training run.",
				inputSchema: { id: z.uuid() },
			},
			async ({ id }) => {
				const run = await host().anvilRuns.get.query({ id });
				return structured({
					checkpoints:
						run.progress?.checkpoints ??
						run.artifacts.checkpoints.map((name) => ({ name })),
				});
			},
		);
		server.registerTool(
			"models_search",
			{
				description: "Search the public Hugging Face model catalog.",
				inputSchema: { query: z.string().trim().max(120) },
			},
			async ({ query }) =>
				structured({
					models: await host().anvilRuns.models.query({
						query,
						sort: "downloads",
					}),
				}),
		);
		server.registerTool(
			"datasets_search",
			{
				description: "Search the public Hugging Face dataset catalog.",
				inputSchema: { query: z.string().trim().max(120) },
			},
			async ({ query }) =>
				structured({
					datasets: await host().anvilRuns.datasets.query({
						query,
						sort: "downloads",
					}),
				}),
		);
		server.registerTool(
			"compute_status",
			{
				description:
					"Read local Python, disk space, CUDA GPU telemetry, and the training queue.",
				inputSchema: {},
			},
			async () =>
				structured({ compute: await host().anvilRuns.compute.query() }),
		);
		const transport = new StdioServerTransport();
		await server.connect(transport);
		await new Promise<void>((resolve) => {
			server.server.onclose = resolve;
		});
		return { data: null };
	},
});

function structured<T extends Record<string, unknown>>(data: T) {
	return {
		content: [{ type: "text" as const, text: JSON.stringify(data) }],
		structuredContent: data,
	};
}
