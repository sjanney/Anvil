import { DEFAULT_LORA_RANK, loraRankAnswer } from "@anvil/core";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { localRunClient } from "../local";
import { structured } from "./structured";

/** Tools that Anvil's chat draws as a card. The answer is the same card in text. */
export function registerCardTools(
	server: McpServer,
	host: () => ReturnType<typeof localRunClient>,
) {
	server.registerTool(
		"lora_rank_card",
		{
			description:
				"Show the user a card about LoRA rank for a model on this machine: how many values each rank trains, their share of the model, and the size of the adapter. The user can try ranks and choose one. Use it when they ask what rank does or which one to take, at most once in a reply. The numbers do not say which rank gives the best result.",
			inputSchema: {
				model: z.string().describe("Hugging Face model ID"),
				rank: z
					.number()
					.int()
					.min(1)
					.max(256)
					.default(DEFAULT_LORA_RANK)
					.describe("The rank that you suggest"),
			},
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
		},
		async ({ model, rank }) =>
			structured(
				loraRankAnswer(
					model,
					await host().anvilRuns.loraShape.query({ id: model }),
					rank,
				),
			),
	);
}
