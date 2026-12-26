import { expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { localRunClient } from "../local";
import { createTrainingServer } from "./training-server";

const id = "00000000-0000-4000-8000-000000000001";

test("an agent launches, reads and cancels a run", async () => {
	const calls: unknown[] = [];
	const run = {
		id,
		logTail: "one\ntwo\nthree\n",
		logTruncated: false,
		provenance: null,
	};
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
		notice: expect.any(String),
		log: "two\nthree",
		truncated: true,
	});
	expect(await call("run_cancel", { id })).toEqual({
		run: { id, logTruncated: false, provenance: null, status: "canceling" },
	});
	expect(calls).toEqual([
		expect.objectContaining({
			projectId: "project",
			spec: { ...spec, args: [], gpuIds: [] },
		}),
		expect.objectContaining({ id }),
	]);
	await client.close();
});

test("run_alert passes its conditions on, and refuses an empty alert", async () => {
	const calls: unknown[] = [];
	const host = {
		anvilRuns: {
			alert: {
				mutate: async (input: unknown) => {
					calls.push(input);
					return { id };
				},
			},
		},
	} as unknown as ReturnType<typeof localRunClient>;
	const [serverTransport, clientTransport] =
		InMemoryTransport.createLinkedPair();
	const client = new Client({ name: "test", version: "0" });
	await createTrainingServer(() => host).connect(serverTransport);
	await client.connect(clientTransport);
	const call = (args: Record<string, unknown>) =>
		client.callTool({ name: "run_alert", arguments: { id, ...args } });
	await call({ metric: "loss", above: 5 });
	expect((await call({ metric: "loss" })).isError).toBe(true);
	expect((await call({})).isError).toBe(true);
	expect(calls).toEqual([
		expect.objectContaining({ id, alert: { metric: "loss", above: 5 } }),
	]);
	await client.close();
});

test("every tool has a description and the experiment ID reaches the host", async () => {
	const calls: unknown[] = [];
	const host = {
		anvilRuns: {
			rerun: {
				mutate: async (input: unknown) => {
					calls.push(input);
					return { run: { id }, differences: { code: true } };
				},
			},
		},
	} as unknown as ReturnType<typeof localRunClient>;
	const [serverTransport, clientTransport] =
		InMemoryTransport.createLinkedPair();
	const client = new Client({ name: "test", version: "0" });
	await createTrainingServer(() => host).connect(serverTransport);
	await client.connect(clientTransport);
	const { tools } = await client.listTools();
	expect(tools.filter(({ description }) => !description)).toEqual([]);
	const result = await client.callTool({
		name: "run_again",
		arguments: { id, seed: 2, experiment: id },
	});
	expect(result.structuredContent).toEqual({
		run: { id },
		differences: { code: true },
	});
	expect(calls).toEqual([
		expect.objectContaining({ id, seed: 2, experimentId: id }),
	]);
	await client.close();
});

test("an agent starts the built-in fine-tune with only a model and data", async () => {
	const calls: unknown[] = [];
	const host = {
		project: {
			list: {
				query: async () => [{ id: "project", name: "Demo", repoPath: "/demo" }],
			},
		},
		workspace: { list: { query: async () => [] } },
		anvilRuns: {
			launchGuided: {
				mutate: async (input: unknown) => {
					calls.push(input);
					return { id };
				},
			},
		},
	} as unknown as ReturnType<typeof localRunClient>;
	const [serverTransport, clientTransport] =
		InMemoryTransport.createLinkedPair();
	const client = new Client({ name: "test", version: "0" });
	await createTrainingServer(() => host).connect(serverTransport);
	await client.connect(clientTransport);
	await client.callTool({
		name: "run_fine_tune",
		arguments: {
			model: "org/tiny",
			dataset: "data/tickets.jsonl",
			experiment: id,
			project: "Demo",
		},
	});
	expect(calls).toEqual([
		expect.objectContaining({
			projectId: "project",
			experimentId: id,
			run: {
				recipe: "lora",
				name: "tiny · tickets",
				model: "org/tiny",
				dataset: "data/tickets.jsonl",
				steps: 200,
				examples: 1000,
				rank: 16,
				learningRate: 0.0002,
				batchSize: 4,
				accumulate: 1,
				maxLength: 512,
			},
		}),
	]);
	await client.close();
});

test("a lead starts a team with defaults, and a worker reports its task", async () => {
	const calls: unknown[] = [];
	const task = { id, key: "a", instructions: "Do a", status: "done" };
	const host = {
		project: {
			list: {
				query: async () => [{ id: "project", name: "Demo", repoPath: "/demo" }],
			},
		},
		workspace: { list: { query: async () => [] } },
		anvilTeams: {
			start: {
				mutate: async (input: unknown) => {
					calls.push(input);
					return { id, goal: "Goal", tasks: [task] };
				},
			},
			reportDone: {
				mutate: async (input: unknown) => {
					calls.push(input);
					return task;
				},
			},
		},
	} as unknown as ReturnType<typeof localRunClient>;
	const [serverTransport, clientTransport] =
		InMemoryTransport.createLinkedPair();
	const client = new Client({ name: "test", version: "0" });
	await createTrainingServer(() => host).connect(serverTransport);
	await client.connect(clientTransport);
	const started = await client.callTool({
		name: "team_start",
		arguments: {
			name: "Team",
			goal: "Goal",
			project: "Demo",
			tasks: [{ key: "a", title: "A", instructions: "Do a" }],
		},
	});
	expect(started.structuredContent).toEqual({
		team: { id, goal: "Goal", tasks: [{ id, key: "a", status: "done" }] },
	});
	await client.callTool({
		name: "task_done",
		arguments: { id, summary: "Finished" },
	});
	expect(calls).toEqual([
		expect.objectContaining({
			projectId: "project",
			maxWorkers: 3,
			tasks: [expect.objectContaining({ dependsOn: [], workspace: "own" })],
		}),
		{ id, summary: "Finished", files: [], runIds: [] },
	]);
	await client.close();
});

test("no agent tool can start a paid run or approve one", async () => {
	const calls: unknown[] = [];
	const host = {
		anvilRuns: {
			resume: {
				mutate: async (input: unknown) => {
					calls.push(input);
					return { id };
				},
			},
		},
	} as unknown as ReturnType<typeof localRunClient>;
	const [serverTransport, clientTransport] =
		InMemoryTransport.createLinkedPair();
	const client = new Client({ name: "test", version: "0" });
	await createTrainingServer(() => host).connect(serverTransport);
	await client.connect(clientTransport);

	const launched = await client.callTool({
		name: "run_launch",
		arguments: {
			spec: { version: 1, name: "Run", command: "python3" },
			place: { kind: "provider", provider: "runpod", gpuType: "RTX 4090" },
		},
	});
	expect(launched.isError).toBe(true);
	await client.callTool({ name: "run_resume", arguments: { id } });
	expect(calls).toEqual([expect.objectContaining({ freeOnly: true })]);
	const { tools } = await client.listTools();
	expect(tools.map(({ name }) => name).join(" ")).not.toMatch(
		/approve|resolve|limit/i,
	);
	await client.close();
});

test("experiment_report returns the page that the host writes", async () => {
	const host = {
		anvilRuns: {
			experiments: {
				report: {
					query: async (input: { id: string }) => ({
						markdown: `# Report of ${input.id}`,
						path: null,
					}),
				},
			},
		},
	} as unknown as ReturnType<typeof localRunClient>;
	const [serverTransport, clientTransport] =
		InMemoryTransport.createLinkedPair();
	const client = new Client({ name: "test", version: "0" });
	await createTrainingServer(() => host).connect(serverTransport);
	await client.connect(clientTransport);
	const result = await client.callTool({
		name: "experiment_report",
		arguments: { id },
	});
	expect(result.structuredContent).toEqual({
		markdown: `# Report of ${id}`,
		path: null,
	});
});
