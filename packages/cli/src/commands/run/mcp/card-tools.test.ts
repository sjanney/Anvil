import { expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { localRunClient } from "../local";
import { createTrainingServer } from "./training-server";

test("the rank card answers with its numbers as text", async () => {
	const host = {
		anvilRuns: {
			loraShape: { query: async () => ({ parameters: 100_000, width: 100 }) },
		},
	} as unknown as ReturnType<typeof localRunClient>;
	const [serverTransport, clientTransport] =
		InMemoryTransport.createLinkedPair();
	const client = new Client({ name: "test", version: "0" });
	await createTrainingServer(() => host).connect(serverTransport);
	await client.connect(clientTransport);
	const { content } = await client.callTool({
		name: "lora_rank_card",
		arguments: { model: "org/tiny", rank: 8 },
	});
	const [{ text }] = content as [{ text: string }];
	expect(text).toStartWith(
		'{"anvilCard":"lora-rank","model":"org/tiny","rank":8,',
	);
	expect(text).toContain(
		'{"rank":8,"trainedValues":800,"share":0.008,"adapterBytes":3200}',
	);
	await client.close();
});
