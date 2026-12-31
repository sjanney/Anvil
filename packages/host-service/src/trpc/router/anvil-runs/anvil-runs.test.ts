import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PassThrough } from "node:stream";
import { inflateSync } from "node:zlib";
import { runSpecSchema } from "@anvil/core";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import {
	createTRPCClient,
	httpBatchStreamLink,
	TRPCClientError,
} from "@trpc/client";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { drizzle } from "drizzle-orm/bun-sqlite";
import SuperJSON from "superjson";
import type { HostDb } from "../../../db";
import * as schema from "../../../db/schema";
import { AnvilRuns } from "../../../runtime/anvil-runs";
import { TrainingError } from "../../../runtime/anvil-runs/training-error";
import type { HostServiceContext } from "../../../types";
import { anvilRunsRouter } from "./anvil-runs";

const target = { projectId: "project", workspaceId: "workspace" };
const terminalId = "terminal";
const agent = {
	terminalId,
	workspaceId: "workspace",
	agentId: "claude",
	startedAt: 1,
};
let root: string;
let sqlite: Database;
let runs: AnvilRuns;
let caller: ReturnType<typeof anvilRunsRouter.createCaller>;
let agents: (typeof agent)[];

const spec = (data?: string[]) =>
	runSpecSchema.parse({ version: 1, name: "Run", command: "python3", data });

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "anvil-router-"));
	mkdirSync(join(root, "worktree"));
	sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	runMigrations(db, resolve(import.meta.dir, "../../../../drizzle"));
	db.insert(schema.projects).values({ id: "project", repoPath: root }).run();
	db.insert(schema.workspaces)
		.values({
			id: "workspace",
			projectId: "project",
			worktreePath: join(root, "worktree"),
			branch: "idea",
		})
		.run();
	runs = new AnvilRuns(
		db as unknown as HostDb,
		root,
		() =>
			Object.assign(new EventEmitter(), {
				stdin: new PassThrough(),
				stdout: new PassThrough(),
				stderr: new PassThrough(),
			}),
		undefined,
		{ freeDiskBytes: () => null },
	);
	agents = [agent];
	caller = anvilRunsRouter.createCaller({
		isAuthenticated: true,
		isLocalCaller: true,
		runtime: { anvilRuns: runs },
		terminalAgentStore: {
			getChatOrTerminalAgent: (id: string) =>
				agents.find((known) => known.terminalId === id),
		},
	} as unknown as HostServiceContext);
});

afterEach(async () => {
	await runs.stop();
	sqlite.close();
	rmSync(root, { recursive: true, force: true });
});

test("an agent's run joins the active experiment of its workspace, unless it says none", async () => {
	const { id } = runs.experiments.start("project", "workspace", {
		goal: "Lower the loss",
		metric: "loss",
		direction: "min",
		maxRuns: 5,
		maxMinutes: 60,
	});
	const launch = (links: { terminalId?: string; experimentId?: "none" }) =>
		caller.launch({ ...target, spec: spec(), ...links });
	expect((await launch({ terminalId }))?.experimentId).toBe(id);
	expect(
		(await launch({ terminalId, experimentId: "none" }))?.experimentId,
	).toBeNull();
	expect((await launch({}))?.experimentId).toBeNull();
});

test("a launch says if Anvil will message the agent, and why not", async () => {
	const launch = (id?: string) =>
		caller.launch({ ...target, spec: spec(), terminalId: id });
	expect(await launch(terminalId)).toMatchObject({ willNotify: true });
	expect(await launch("closed")).toMatchObject({
		willNotify: false,
		notifyReason: expect.stringContaining("anvil run wait"),
	});
});

test("missing data is refused before the run waits in the queue", async () => {
	writeFileSync(join(root, "ignored.jsonl"), "{}");
	const launch = (path: string) =>
		caller.launch({ ...target, spec: spec([path]) });
	await expect(launch("missing.jsonl")).rejects.toThrow("does not exist");
	await expect(launch("ignored.jsonl")).rejects.toThrow(
		join(root, "ignored.jsonl"),
	);
	expect(runs.list()).toHaveLength(0);
	expect(await launch(join(root, "ignored.jsonl"))).toBeDefined();
});

test("the page of a run reads each checkpoint once", async () => {
	const run = await caller.launch({ ...target, spec: spec() });
	const id = run?.id ?? "";
	const folder = join(root, id, "checkpoints", "step-7");
	const state = '{"step":7,"validation_loss":0.25}';
	mkdirSync(folder, { recursive: true });
	writeFileSync(join(folder, "anvil_checkpoint.json"), state);
	writeFileSync(join(root, id, "metrics.jsonl"), '{"step":7,"loss":0.5}\n');
	const parse = spyOn(JSON, "parse");
	try {
		const { artifacts, progress } = await caller.get({ id });
		expect(parse.mock.calls.filter(([text]) => text === state)).toHaveLength(1);
		expect(artifacts).toEqual({
			path: join(root, id),
			metrics: { loss: 0.5 },
			checkpoints: ["step-7"],
		});
		expect(Object.keys(progress).sort()).toEqual([
			"checkpoints",
			"dataReport",
			"samples",
		]);
		expect(progress.checkpoints).toMatchObject([
			{ name: "step-7", validationLoss: 0.25 },
		]);
	} finally {
		parse.mockRestore();
	}
});

test("a remote run is refused when its data cannot go with it", async () => {
	writeFileSync(join(root, "ignored.jsonl"), "{}");
	const place = {
		kind: "provider",
		provider: "runpod",
		gpuType: "RTX 4090",
	} as const;
	const request = { ...target, place };
	const propose = (path: string) =>
		caller.propose({ ...request, spec: spec([path]) });
	await expect(propose("missing.jsonl")).rejects.toThrow("does not exist");
	await expect(propose("ignored.jsonl")).rejects.toThrow("Copy");
	await expect(propose(join(root, "ignored.jsonl"))).rejects.toThrow("Copy");
	await expect(
		caller.launch({ ...request, spec: spec(["missing.jsonl"]) }),
	).rejects.toThrow("does not exist");
	await expect(
		caller.proposeGuided({
			...request,
			run: {
				recipe: "lora",
				name: "Fine-tune",
				model: "org/model",
				dataset: "missing.jsonl",
			},
		}),
	).rejects.toThrow("does not exist");
	expect(runs.list()).toHaveLength(0);
	expect(runs.proposals.list()).toHaveLength(0);
});

test("an answer reaches the app while the model writes it", async () => {
	const context = {
		isAuthenticated: true,
		isLocalCaller: true,
		runtime: { anvilRuns: runs },
	} as unknown as HostServiceContext;
	const client = createTRPCClient<typeof anvilRunsRouter>({
		links: [
			httpBatchStreamLink({
				url: "http://host.test/trpc",
				transformer: SuperJSON,
				fetch: (async (url: string, init: RequestInit) =>
					await fetchRequestHandler({
						endpoint: "/trpc",
						req: new Request(url, init),
						router: anvilRunsRouter,
						createContext: () => context,
					})) as never,
			}),
		],
	});
	spyOn(runs.checkpoints, "modelSource").mockResolvedValue({ model: "a" });
	const end = Promise.withResolvers<void>();
	const answer = { text: "Hello", cut: false, leftOut: 0 };
	spyOn(runs.playground, "generate").mockImplementation(
		async (...[, , , , onText]) => {
			onText?.("Hel");
			await end.promise;
			return answer;
		},
	);
	const question = { prompt: "Hi", model: "org/a" };
	const parts = [];
	for await (const part of await client.playgroundStream.mutate(question)) {
		parts.push(part);
		// The answer ends only after its first text arrived.
		end.resolve();
	}
	expect(parts).toEqual([
		{ type: "text", text: "Hel" },
		{ type: "answer", answer },
	]);

	spyOn(runs.playground, "generate").mockRejectedValue(
		new TrainingError("PRECONDITION_FAILED", "No memory left"),
	);
	const failure = await Array.fromAsync(
		await client.playgroundStream.mutate(question),
	).catch((error) => error);
	expect(failure).toBeInstanceOf(TRPCClientError);
	expect(failure.message).toBe("No memory left");
});

test("an eval uses the test set that it names", async () => {
	spyOn(runs.checkpoints, "modelSource").mockResolvedValue({ model: "a" });
	const examples = [{ prompt: "2 + 2", expected: "4" }];
	await caller.testSets.save({ name: "math", scoring: "number", examples });
	const launch = spyOn(runs.launcher, "launch").mockResolvedValue(undefined);
	const evaluation = {
		id: crypto.randomUUID(),
		projectId: "project",
		name: "Eval",
		model: "org/a",
	};
	await caller.evaluate({ ...evaluation, testSet: "math" });
	expect(launch.mock.calls[0]?.[2]).toMatchObject({
		configuration: { recipe: "evaluation", testSet: "math@1" },
	});
	const payload = launch.mock.calls[0]?.[1].args?.at(-1) ?? "";
	expect(
		JSON.parse(inflateSync(Buffer.from(payload, "base64")).toString()),
	).toMatchObject({ scoring: "number", examples });

	await expect(
		caller.evaluate({ ...evaluation, testSet: "math", examples }),
	).rejects.toThrow("not both");
	await expect(caller.evaluate(evaluation)).rejects.toThrow("not both");
	await expect(
		caller.evaluate({ ...evaluation, testSet: "math@2" }),
	).rejects.toThrow("no test set");
});

test("an eval of a run joins the experiment that its test set scores", async () => {
	spyOn(runs.checkpoints, "modelSource").mockResolvedValue({ model: "a" });
	const examples = [{ prompt: "2 + 2", expected: "4" }];
	await caller.testSets.save({ name: "sums", scoring: "number", examples });
	const launch = spyOn(runs.launcher, "launch").mockResolvedValue(undefined);
	const judgedBy = spyOn(runs.experiments, "judgedBy").mockReturnValue("e");
	const evaluation = {
		id: crypto.randomUUID(),
		projectId: "project",
		name: "Eval",
		checkpointRunId: crypto.randomUUID(),
		testSet: "sums",
	};
	await caller.evaluate(evaluation);
	expect(judgedBy).toHaveBeenCalledWith(evaluation.checkpointRunId, "sums@1");
	expect(launch.mock.calls[0]?.[2]).toMatchObject({
		experimentId: "e",
		configuration: { scoredRunId: evaluation.checkpointRunId },
	});

	// Another way to score gives a number that does not compare.
	await caller.evaluate({ ...evaluation, scoring: "contains" });
	expect(launch.mock.calls[1]?.[2]?.experimentId).toBeUndefined();
	expect(launch.mock.calls[1]?.[2]?.configuration?.testSet).toBeUndefined();
});
