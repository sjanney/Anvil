import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PassThrough } from "node:stream";
import { runSpecSchema } from "@anvil/core";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../../db";
import * as schema from "../../../db/schema";
import { AnvilRuns } from "../../../runtime/anvil-runs";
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
