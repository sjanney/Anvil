import { runSpecSchema } from "@anvil/core";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { localRunClient } from "../local";
import { resolveRunTarget } from "../target";

const runId = { id: z.uuid().describe("Run ID") };
const launchInput = {
	spec: runSpecSchema,
	project: z
		.string()
		.optional()
		.describe(
			"Project name, path, or ID. Omit it to use the current workspace's project.",
		),
};
const search = {
	query: z.string().trim().max(120).describe("Words to search for"),
};
const reads = {
	readOnlyHint: true,
	destructiveHint: false,
	openWorldHint: false,
};

export function createTrainingServer(
	host: () => ReturnType<typeof localRunClient>,
) {
	const server = new McpServer({ name: "anvil-training", version: "1.0.0" });

	server.registerTool(
		"run_launch",
		{
			description:
				"Start a training run on this machine. The command runs from the project root without a shell. Runs start one at a time, in order. Without gpuIds the run uses the CPU. Returns the run ID; use run_get to follow it. If the user asks to review the run first, use run_propose.",
			inputSchema: launchInput,
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				openWorldHint: true,
			},
		},
		async ({ spec, project }) => {
			const client = host();
			const target = await resolveRunTarget(client, project);
			return structured({
				run: await client.anvilRuns.launch.mutate({ ...target, spec }),
			});
		},
	);
	server.registerTool(
		"run_propose",
		{
			description:
				"Show a training run to the user for approval in Anvil. It starts only after the user approves it. Use this when the user asks to review a run before it starts.",
			inputSchema: launchInput,
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				openWorldHint: false,
			},
		},
		async ({ spec, project }) => {
			const client = host();
			const target = await resolveRunTarget(client, project);
			return structured(
				await client.anvilRuns.propose.mutate({ ...target, spec }),
			);
		},
	);
	server.registerTool(
		"run_cancel",
		{
			description:
				"Cancel a queued or running training run. A running script has 30 seconds to save a checkpoint, so the status can be canceling at first.",
			inputSchema: runId,
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				openWorldHint: false,
				idempotentHint: true,
			},
		},
		async ({ id }) => {
			const { logTail: _, ...run } = await host().anvilRuns.cancel.mutate({
				id,
			});
			return structured({ run });
		},
	);
	server.registerTool(
		"run_list",
		{
			description: "List the 100 most recent training runs on this machine.",
			inputSchema: {},
			annotations: reads,
		},
		async () => structured({ runs: await host().anvilRuns.list.query() }),
	);
	server.registerTool(
		"run_get",
		{
			description:
				"Get the status, exit code, metrics and checkpoints of a training run. Use run_logs for its output.",
			inputSchema: runId,
			annotations: reads,
		},
		async ({ id }) => {
			const { logTail: _, ...run } = await host().anvilRuns.get.query({ id });
			return structured({ run });
		},
	);
	server.registerTool(
		"run_logs",
		{
			description: "Read the last output lines of a training run.",
			inputSchema: {
				...runId,
				lines: z.number().int().min(1).max(1000).default(100),
			},
			annotations: reads,
		},
		async ({ id, lines }) => {
			const run = await host().anvilRuns.get.query({ id });
			const all = run.logTail.trimEnd().split("\n");
			return structured({
				log: all.slice(-lines).join("\n"),
				truncated: run.logTruncated || all.length > lines,
			});
		},
	);
	server.registerTool(
		"checkpoints_list",
		{
			description: "List the checkpoints saved by a training run.",
			inputSchema: runId,
			annotations: reads,
		},
		async ({ id }) => {
			const { progress } = await host().anvilRuns.get.query({ id });
			return structured({ checkpoints: progress.checkpoints });
		},
	);
	server.registerTool(
		"models_search",
		{
			description: "Search the public Hugging Face model catalog.",
			inputSchema: search,
			annotations: { ...reads, openWorldHint: true },
		},
		async ({ query }) =>
			structured({ models: await host().anvilRuns.models.query({ query }) }),
	);
	server.registerTool(
		"datasets_search",
		{
			description: "Search the public Hugging Face dataset catalog.",
			inputSchema: search,
			annotations: { ...reads, openWorldHint: true },
		},
		async ({ query }) =>
			structured({
				datasets: await host().anvilRuns.datasets.query({ query }),
			}),
	);
	server.registerTool(
		"compute_status",
		{
			description:
				"Read local Python, disk space, CUDA GPUs, and the training queue.",
			inputSchema: {},
			annotations: reads,
		},
		async () => structured({ compute: await host().anvilRuns.compute.query() }),
	);
	return server;
}

function structured<T extends Record<string, unknown>>(data: T) {
	return {
		content: [{ type: "text" as const, text: JSON.stringify(data) }],
		structuredContent: data,
	};
}
