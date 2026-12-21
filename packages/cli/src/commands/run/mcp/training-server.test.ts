import { expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { localRunClient } from "../local";
import { createTrainingServer } from "./training-server";

const id = "00000000-0000-4000-8000-000000000001";

test("an agent launches, reads and cancels a run", async () => {
	const calls: unknown[] = [];
	const run = { id, logTail: "one\ntwo\nthree\n", logTruncated: false };
	const host = {
		project: {
			list: {
				query: async () => [{ id: "project", name: "Demo", repoPath: "/demo" }],
			},
		},
		workspace: { list: { query: async () => [] } },
		anvilRuns: {
			launch: {
				mutate: async (input: unknown) => {
					calls.push(input);
					return { id, status: "running" };
				},
			},
			cancel: {
				mutate: async (input: unknown) => {
					calls.push(input);
					return { ...run, status: "canceling" };
				},
			},
			get: { query: async () => run },
		},
	} as unknown as ReturnType<typeof localRunClient>;
	const [serverTransport, clientTransport] =
		InMemoryTransport.createLinkedPair();
	const client = new Client({ name: "test", version: "0" });
	await createTrainingServer(() => host).connect(serverTransport);
	await client.connect(clientTransport);
	const call = async (name: string, args: Record<string, unknown>) =>
		(await client.callTool({ name, arguments: args })).structuredContent;

	const spec = { version: 1, name: "Run", command: "python3" };
	expect(await call("run_launch", { spec, project: "Demo" })).toEqual({
		run: { id, status: "running" },
	});
	expect(await call("run_logs", { id, lines: 2 })).toEqual({
		log: "two\nthree",
		truncated: true,
	});
	expect(await call("run_cancel", { id })).toEqual({
		run: { id, logTruncated: false, status: "canceling" },
	});
	expect(calls).toEqual([
		expect.objectContaining({
			projectId: "project",
			spec: { ...spec, args: [], gpuIds: [] },
		}),
		{ id },
	]);
	await client.close();
});
