import { afterEach, expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { localRunClient } from "../../local";
import { createTrainingServer } from "../training-server";

const id = "00000000-0000-4000-8000-000000000001";
const examples = [{ prompt: "1+1", expected: "2" }];
let client: Client | undefined;

afterEach(() => client?.close());

async function connect(anvilRuns: unknown, projects = ["Demo"]) {
	const host = {
		project: {
			list: {
				query: async () =>
					projects.map((name) => ({ id: name, name, repoPath: `/${name}` })),
			},
		},
		workspace: { list: { query: async () => [] } },
		anvilRuns,
	} as unknown as ReturnType<typeof localRunClient>;
	const [serverTransport, clientTransport] =
		InMemoryTransport.createLinkedPair();
	const connected = new Client({ name: "test", version: "0" });
	client = connected;
	await createTrainingServer(() => host).connect(serverTransport);
	await connected.connect(clientTransport);
	return (name: string, args: Record<string, unknown>) =>
		connected.callTool({ name, arguments: args });
}

const recorder = (calls: unknown[]) => ({
	mutate: async (input: unknown) => {
		calls.push(input);
		return { id, logTail: "", provenance: null };
	},
});

test("an evaluation reaches the host, and a repeated request keeps its ID", async () => {
	const calls: unknown[] = [];
	const call = await connect({ evaluate: recorder(calls) });
	await call("run_evaluate", {
		name: "Eval",
		checkpointRun: id,
		examples,
		requestId: id,
		project: "Demo",
	});
	expect(calls).toEqual([
		expect.objectContaining({
			id,
			projectId: "Demo",
			checkpointRunId: id,
			examples,
		}),
	]);
});

test("an error tells the agent what to do next", async () => {
	const call = await connect({}, ["One", "Two"]);
	const result = await call("run_evaluate", {
		name: "Eval",
		model: "org/tiny",
		examples,
		project: "Three",
	});
	expect(result.isError).toBe(true);
	expect(JSON.stringify(result.content)).toContain("One (One)");
});

test("two evaluations can be compared example by example", async () => {
	const other = "00000000-0000-4000-8000-000000000002";
	const row = { prompt: "2 + 2", expected: "4" };
	const call = await connect({
		answers: {
			query: async (input: { id: string }) =>
				input.id === id
					? [{ ...row, answer: "5", correct: false }]
					: input.id === other
						? [{ ...row, answer: "4", correct: true }]
						: [],
		},
	});
	const result = await call("answers_compare", { first: id, second: other });
	expect(result.structuredContent).toEqual({
		bothRight: 0,
		bothWrong: 0,
		unmatched: 0,
		onlyFirstRight: 0,
		onlySecondRight: 1,
		onlyFirst: [],
		onlySecond: [{ ...row, first: "5", second: "4" }],
	});
	const none = await call("answers_compare", {
		first: id,
		second: "00000000-0000-4000-8000-000000000003",
	});
	expect(none.isError).toBe(true);
});

test("a paid fine-tune is only possible as a proposal", async () => {
	const launched: unknown[] = [];
	const proposed: unknown[] = [];
	const call = await connect({
		launchGuided: recorder(launched),
		proposeGuided: recorder(proposed),
	});
	const run = {
		model: "org/tiny",
		dataset: "a.jsonl",
		project: "Demo",
		place: { kind: "provider", provider: "runpod", gpuType: "RTX 4090" },
	};
	const refused = await call("run_fine_tune", run);
	expect(refused.isError).toBe(true);
	expect(JSON.stringify(refused.content)).toContain("propose: true");
	await call("run_fine_tune", { ...run, propose: true, maxMinutes: 30 });
	expect(launched).toEqual([]);
	expect(proposed).toEqual([
		expect.objectContaining({ maxMinutes: 30, place: run.place }),
	]);
});

test("the wrong answers of an evaluation can be read alone", async () => {
	const answers = [{ correct: true }, { correct: false }, { correct: false }];
	const call = await connect({ answers: { query: async () => answers } });
	const result = await call("run_answers", { id, wrongOnly: true, limit: 1 });
	expect(result.structuredContent).toEqual({
		notice: expect.any(String),
		answers: [{ correct: false }],
		total: 2,
	});
});

test("the setup starts only when the agent asks for it", async () => {
	let starts = 0;
	const call = await connect({
		startTrainingSetup: { mutate: async () => starts++ },
		trainingSetup: { query: async () => ({ state: "running" }) },
	});
	await call("training_setup", {});
	expect(starts).toBe(0);
	const result = await call("training_setup", { action: "start" });
	expect(starts).toBe(1);
	expect(result.structuredContent).toEqual({ setup: { state: "running" } });
});

test("a dataset check reads the file of the named project", async () => {
	const calls: unknown[] = [];
	const call = await connect({
		datasetCheck: {
			query: async (input: unknown) => {
				calls.push(input);
				return { state: "no-packages" };
			},
		},
	});
	await call("dataset_check", { dataset: "rows.jsonl", project: "Demo" });
	expect(calls).toMatchObject([{ projectId: "Demo", dataset: "rows.jsonl" }]);
});
