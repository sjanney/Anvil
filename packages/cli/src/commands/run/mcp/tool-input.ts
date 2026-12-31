import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { localRunClient } from "../local";

/** Adds the tools of one feature. `host` connects when a tool runs. */
export type RegisterTools = (
	server: McpServer,
	host: () => ReturnType<typeof localRunClient>,
) => void;

export const runId = { id: z.uuid().describe("Run ID") };
export const project = z
	.string()
	.optional()
	.describe(
		"Project name, path, or ID. Omit it to use the current workspace's project.",
	);

export const requestId = z
	.uuid()
	.optional()
	.describe(
		"A new UUID that you choose. If a call fails or times out, repeat it with the same UUID: Anvil starts the run only once.",
	);
export const linkInput = {
	experiment: z
		.uuid()
		.or(z.literal("none"))
		.optional()
		.describe(
			"Experiment ID. The run uses that experiment's budget. Without it, a new run joins the one active experiment of your workspace. Use none for a smoke run.",
		),
	hypothesis: z
		.string()
		.max(4000)
		.optional()
		.describe("What you expect this run to show, written before it starts"),
};

export const writes = {
	readOnlyHint: false,
	destructiveHint: false,
	openWorldHint: false,
};

export const reads = {
	readOnlyHint: true,
	destructiveHint: false,
	openWorldHint: false,
};
