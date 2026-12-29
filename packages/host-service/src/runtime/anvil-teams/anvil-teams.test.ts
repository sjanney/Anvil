import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { teamInputSchema, teamTaskReportSchema } from "@anvil/core";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import { AnvilTeams } from "./anvil-teams";
import type { WorkerHost, WorkerStatus } from "./types";

const GB = 1024 ** 3;
const lead: TerminalAgentBinding = {
	terminalId: "lead",
	workspaceId: "lead-workspace",
	agentId: "claude",
	startedAt: 1,
	lastEventAt: 1,
	lastEventType: "Stop",
};
const report = teamTaskReportSchema.parse({ summary: "Finished" });
const task = (key: string, rest: object = {}) => ({
	key,
	title: key,
	instructions: `Do ${key}`,
	...rest,
});

function setup() {
	const sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
	const launched: Parameters<WorkerHost["launch"]>[0][] = [];
	const stopped: string[] = [];
	const sent: { to: string; text: string }[] = [];
	const statuses = new Map<string, WorkerStatus>();
	const state = {
		freeBytes: 100 * GB,
		uncommitted: false,
		failLaunch: false,
		launchGate: Promise.resolve(),
	};
	const open = () =>
		new AnvilTeams(db as unknown as HostDb, {
			workers: {
				hasAgent: (agent) => agent !== "missing",
				createWorkspace: async ({ name }) => ({ branch: name }),
				launch: async (input) => {
					if (state.failLaunch) throw new Error("no such model");
					launched.push(input);
					await state.launchGate;
					return {};
				},
				status: async ({ terminalId }) =>
					statuses.get(terminalId) ?? { state: "working" },
				stop: async ({ terminalId }) => {
					stopped.push(terminalId);
				},
				hasUncommittedFiles: async () => state.uncommitted,
				freeBytes: () => state.freeBytes,
			},
			outbox: {
				add: ({ terminalId }, text) => {
					sent.push({ to: terminalId, text });
				},
			},
			findAgent: (expected) => expected,
			pollMs: 1,
			goneMs: 5,
			idleMs: 0,
		});
	const teams = open();
	const start = (tasks: object[], maxWorkers = 3) =>
		teams.start(
			{
				...teamInputSchema.parse({
					name: "Team",
					goal: "Goal",
					maxWorkers,
					tasks,
				}),
				projectId: "project",
				workspaceId: "lead-workspace",
			},
			lead,
		);
	const find = async (teamId: string, key: string) => {
		const found = (await teams.get(teamId)).tasks.find(
			(other) => other.key === key,
		);
		if (!found) throw new Error(`No task ${key}`);
		return found;
	};
	const untilStatus = async (teamId: string, key: string, status: string) => {
		while ((await find(teamId, key)).status !== status) await Bun.sleep(1);
		return find(teamId, key);
	};
	const agent = (terminalId: string, lastEventAt = Date.now()) => ({
		...lead,
		terminalId,
		lastEventAt,
	});
	return {
		db,
		teams,
		open,
		launched,
		stopped,
		sent,
		statuses,
		state,
		start,
		find,
		untilStatus,
		agent,
		[Symbol.dispose]: () => {
			teams.stop();
			sqlite.close();
		},
	};
}

const until = async (done: () => boolean) => {
	while (!done()) await Bun.sleep(1);
};

test("starts a task when the tasks before it are done, and gives it their results", async () => {
	using host = setup();
	const { id } = await host.start([task("a"), task("b", { dependsOn: ["a"] })]);
	const a = await host.untilStatus(id, "a", "running");
	expect((await host.find(id, "b")).waitReason).toBe("dependencies");
	await host.teams.reportDone(a.id, report);
	await host.untilStatus(id, "b", "running");
	expect(host.launched).toHaveLength(2);
	expect(host.launched[1]?.prompt).toContain("Finished");
	expect(host.launched[1]?.prompt).toContain("git merge Team a");
	expect(host.sent).toHaveLength(1);
	expect(host.sent[0]?.to).toBe("lead");
	expect(host.sent[0]?.text).not.toContain("Finished");
});

test("never runs more workers than the limit", async () => {
	using host = setup();
	const { id } = await host.start([task("a"), task("b")], 1);
	const a = await host.untilStatus(id, "a", "running");
	await Bun.sleep(10);
	expect(await host.find(id, "b")).toMatchObject({
		status: "waiting",
		waitReason: "worker_limit",
	});
	await host.teams.reportDone(a.id, report);
	await host.untilStatus(id, "b", "running");
});

test("waits for disk space, tells the lead once, and still starts shared work", async () => {
	using host = setup();
	host.state.freeBytes = 5 * GB;
	const { id } = await host.start([
		task("code"),
		task("read", { workspace: "lead" }),
	]);
	await host.untilStatus(id, "read", "running");
	expect(host.launched[0]?.workspaceId).toBe("lead-workspace");
	await Bun.sleep(10);
	expect((await host.find(id, "code")).waitReason).toBe("disk_low");
	expect(host.sent).toHaveLength(1);
	host.state.freeBytes = 100 * GB;
	await host.untilStatus(id, "code", "running");
});

test("refuses a report that leaves work uncommitted or names an unknown run", async () => {
	using host = setup();
	const { id } = await host.start([task("a")]);
	const a = await host.untilStatus(id, "a", "running");
	host.state.uncommitted = true;
	await expect(host.teams.reportDone(a.id, report)).rejects.toThrow(
		"not committed",
	);
	await expect(
		host.teams.reportDone(a.id, { ...report, runIds: [crypto.randomUUID()] }),
	).rejects.toThrow("do not exist");
	await host.teams.reportDone(a.id, report, true);
	expect((await host.find(id, "a")).status).toBe("done");
});

test("the list names the tasks that wait for a person, until they go on", async () => {
	using host = setup();
	const { id } = await host.start([task("ask"), task("permit"), task("work")]);
	const waiting = async () =>
		(await host.teams.list())[0]?.waitingTasks.map(({ title }) => title);
	const ask = await host.untilStatus(id, "ask", "running");
	const permit = await host.untilStatus(id, "permit", "running");
	await host.untilStatus(id, "work", "running");
	expect(await waiting()).toEqual([]);

	host.teams.reportBlocked(ask.id, "Which tokenizer?");
	host.statuses.set(permit.terminalId ?? "", { state: "needs_input" });
	expect(await waiting()).toEqual(["ask", "permit"]);

	await host.teams.continueTask(ask.id, "Use BPE");
	host.statuses.delete(permit.terminalId ?? "");
	expect(await waiting()).toEqual([]);

	host.state.freeBytes = 5 * GB;
	const more = { dependsOn: [], workspace: "own" as const };
	await host.teams.addTasks(id, [
		{ ...task("late"), ...more },
		{ ...task("later"), ...more },
	]);
	await host.untilStatus(id, "ask", "running");
	await host.teams.reportDone(ask.id, report);
	expect(await waiting()).toEqual(["late"]);
	await host.teams.stopTeam(id);
	expect(await waiting()).toEqual([]);
});

test("a blocked worker continues in its own session with the lead's answer", async () => {
	using host = setup();
	const { id } = await host.start([task("a")]);
	const a = await host.untilStatus(id, "a", "running");
	host.teams.reportBlocked(a.id, "Which tokenizer?");
	expect(host.sent[0]?.text).toContain("is blocked");
	const terminalId = a.terminalId ?? "";
	host.statuses.set(terminalId, {
		state: "idle",
		agent: host.agent(terminalId, 1),
	});
	await host.teams.continueTask(a.id, "Use BPE");
	await host.untilStatus(id, "a", "running");
	expect(host.launched).toHaveLength(1);
	expect(host.sent[1]).toMatchObject({ to: terminalId });
	expect(host.sent[1]?.text).toContain("Use BPE");
});

test("an answer from the user says so to the worker, and tells the lead", async () => {
	using host = setup();
	const { id } = await host.start([task("a"), task("b")]);
	const a = await host.untilStatus(id, "a", "running");
	const b = await host.untilStatus(id, "b", "running");
	for (const { terminalId } of [a, b])
		host.statuses.set(terminalId ?? "", {
			state: "working",
			agent: host.agent(terminalId ?? ""),
		});
	host.teams.reportBlocked(a.id, "Which tokenizer?");
	host.sent.length = 0;

	await host.teams.continueTask(a.id, "Use BPE", true);
	await until(() => host.sent.length === 2);
	const toLead = host.sent.find(({ to }) => to === "lead")?.text;
	const toWorker = host.sent.find(({ to }) => to === a.terminalId)?.text;
	expect(toLead).toContain("Use BPE");
	expect(toLead).toContain("user");
	expect(toWorker).toContain("The user says:\nUse BPE");
	expect(toWorker).not.toContain("lead agent");

	host.sent.length = 0;
	await host.teams.continueTask(b.id, "Smaller batch");
	expect(host.sent).toHaveLength(1);
	expect(host.sent[0]?.text).toContain("The lead agent says:\nSmaller batch");
});

test("a stopped task starts again, and then the tasks that wait for it", async () => {
	using host = setup();
	const { id } = await host.start([task("a"), task("b", { dependsOn: ["a"] })]);
	const a = await host.untilStatus(id, "a", "running");
	await host.teams.stopTask(a.id);
	host.statuses.set(a.terminalId ?? "", { state: "gone" });
	await host.teams.continueTask(a.id, undefined, true);
	const again = await host.untilStatus(id, "a", "running");
	expect(again.workspaceId).toBe(a.workspaceId);
	expect(host.launched[1]?.prompt).toContain("Earlier work");
	await host.teams.reportDone(a.id, report);
	const b = await host.untilStatus(id, "b", "running");

	const late = await host.start([task("c"), task("d", { dependsOn: ["c"] })]);
	const d = await host.find(late.id, "d");
	await host.teams.stopTask(d.id);
	await host.teams.continueTask(d.id, undefined, true);
	const c = await host.untilStatus(late.id, "c", "running");
	await host.teams.reportDone(c.id, report);
	await host.untilStatus(late.id, "d", "running");
	expect(host.launched.at(-1)?.prompt).not.toContain("Earlier work");
	expect(b.status).toBe("running");
});

test("a task that is stopped and started again during its launch keeps one worker", async () => {
	using host = setup();
	const release = Promise.withResolvers<void>();
	host.state.launchGate = release.promise;
	const { id } = await host.start([task("a")]);
	await until(() => host.launched.length === 1);
	const a = await host.find(id, "a");
	await host.teams.stopTask(a.id);
	host.statuses.set(a.terminalId ?? "", { state: "gone" });
	await host.teams.continueTask(a.id, "Again", true);
	release.resolve();
	await host.untilStatus(id, "a", "running");
	expect(host.stopped).toEqual([a.terminalId ?? ""]);
	expect(host.launched).toHaveLength(2);
	expect(host.launched[1]?.prompt).toContain("Again");
});

test("a worker that closes fails its task, and a new one continues in its workspace", async () => {
	using host = setup();
	const { id } = await host.start([task("a")]);
	const a = await host.untilStatus(id, "a", "running");
	host.statuses.set(a.terminalId ?? "", { state: "gone" });
	await host.untilStatus(id, "a", "failed");
	expect(host.sent[0]?.text).toContain("closed without a report");
	await host.teams.continueTask(a.id, "Try again");
	const again = await host.untilStatus(id, "a", "running");
	expect(again.workspaceId).toBe(a.workspaceId);
	expect(host.launched[1]?.prompt).toContain("Try again");
	expect(again.terminalId).not.toBe(a.terminalId);
});

test("asks a silent worker for its report once, then tells the lead", async () => {
	using host = setup();
	const { id } = await host.start([task("a")]);
	const { terminalId } = await host.untilStatus(id, "a", "running");
	const worker = terminalId ?? "";
	host.statuses.set(worker, { state: "idle", agent: host.agent(worker) });
	await until(() => host.sent.length === 1);
	expect(host.sent[0]).toMatchObject({ to: worker });
	await Bun.sleep(10);
	expect(host.sent).toHaveLength(1);
	host.statuses.set(worker, { state: "idle", agent: host.agent(worker) });
	await until(() => host.sent.length === 2);
	expect(host.sent[1]).toMatchObject({ to: "lead" });
});

test("a worker that waits for its training run is not silent", async () => {
	using host = setup();
	const { id } = await host.start([task("a")]);
	const { terminalId } = await host.untilStatus(id, "a", "running");
	const worker = terminalId ?? "";
	host.db
		.insert(schema.anvilTrainingRuns)
		.values({
			id: "run",
			projectId: "project",
			spec: {} as never,
			status: "running",
			createdAt: 1,
			notify: host.agent(worker),
		})
		.run();
	host.statuses.set(worker, { state: "idle", agent: host.agent(worker) });
	await Bun.sleep(15);
	expect(host.sent).toEqual([]);
});

test("stops all workers, and tells the lead only when the user did it", async () => {
	using host = setup();
	const first = await host.start([task("a"), task("b", { dependsOn: ["a"] })]);
	const a = await host.untilStatus(first.id, "a", "running");
	const team = await host.teams.stopTeam(first.id);
	expect(team.tasks.map(({ status }) => status)).toEqual([
		"canceled",
		"canceled",
	]);
	expect(host.stopped).toEqual([a.terminalId ?? ""]);
	expect(host.sent).toHaveLength(1);
	await expect(host.teams.reportDone(a.id, report)).rejects.toThrow(
		"was stopped",
	);

	const second = await host.start([task("a")]);
	await host.untilStatus(second.id, "a", "running");
	await host.teams.stopTeam(second.id, "lead");
	expect(host.sent).toHaveLength(1);
});

test("a team outlives the host", async () => {
	using host = setup();
	const { id } = await host.start([task("a"), task("b", { dependsOn: ["a"] })]);
	const a = await host.untilStatus(id, "a", "running");
	host.teams.stop();
	host.db.update(schema.anvilTeamTasks).set({ status: "starting" }).run();
	const after = host.open();
	const [first, second] = (await after.get(id)).tasks;
	expect(first?.status).toBe("running");
	expect(second?.status).toBe("waiting");
	await after.reportDone(a.id, report);
	await until(() => host.launched.length === 2);
	after.stop();
});

test("reports a launch that failed, and refuses plans that cannot run", async () => {
	using host = setup();
	host.state.failLaunch = true;
	const { id } = await host.start([task("a")]);
	expect((await host.untilStatus(id, "a", "failed")).reason).toBe(
		"no such model",
	);
	expect(host.sent[0]?.text).toContain("could not start");
	await expect(host.start([task("a", { agent: "missing" })])).rejects.toThrow(
		"not set up",
	);
	await expect(host.start([task("a", { dependsOn: ["b"] })])).rejects.toThrow(
		"depends on b",
	);
});

test("a worker cannot start its own team", async () => {
	using host = setup();
	const { id } = await host.start([task("a")]);
	const { terminalId } = await host.untilStatus(id, "a", "running");
	await expect(
		host.teams.start(
			{
				...teamInputSchema.parse({
					name: "Nested",
					goal: "Goal",
					tasks: [task("a")],
				}),
				projectId: "project",
			},
			host.agent(terminalId ?? ""),
		),
	).rejects.toThrow("cannot start a team");
});
