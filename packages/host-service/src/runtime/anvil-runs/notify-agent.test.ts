import { Database } from "bun:sqlite";
import { expect, spyOn, test } from "bun:test";
import { resolve } from "node:path";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import { AgentOutbox, findRecipient, noticeText } from "./notify-agent";

const agent: TerminalAgentBinding = {
	terminalId: "terminal",
	workspaceId: "workspace",
	agentId: "claude",
	agentSessionId: "conversation",
	launchId: "launch",
	startedAt: 1,
	lastEventAt: 1,
	lastEventType: "Stop",
};

function setup() {
	const sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
	const state: { agent?: TerminalAgentBinding; failures: number } = {
		failures: 0,
	};
	const sent: string[] = [];
	const open = () =>
		new AgentOutbox(db as unknown as HostDb, {
			getAgent: () => state.agent,
			send: async (_, text) => {
				if (state.failures-- > 0) throw new Error("not ready");
				sent.push(text);
			},
			pollMs: 1,
		});
	const waiting = () => db.select().from(schema.anvilAgentMessages).all();
	return { state, sent, open, waiting, [Symbol.dispose]: () => sqlite.close() };
}

const until = async (done: () => boolean) => {
	while (!done()) await Bun.sleep(1);
};

test("sends all waiting messages at the end of the agent's turn", async () => {
	using host = setup();
	host.state.agent = { ...agent, lastEventType: "Start" };
	const outbox = host.open();
	outbox.add(agent, "one");
	outbox.add(agent, "two");
	await Bun.sleep(10);
	expect(host.sent).toEqual([]);
	host.state.agent = agent;
	await until(() => host.waiting().length === 0);
	expect(host.sent).toEqual(["one\n\ntwo"]);
	outbox.stop();
});

test("a message outlives the host and waits for the agent to return", async () => {
	using host = setup();
	const before = host.open();
	before.stop();
	before.add(agent, "interrupted");
	const after = host.open();
	await Bun.sleep(10);
	expect(host.waiting()).toHaveLength(1);
	host.state.agent = agent;
	await until(() => host.waiting().length === 0);
	expect(host.sent).toEqual(["interrupted"]);
	after.stop();
});

test("tries again when the agent could not take the message", async () => {
	const warn = spyOn(console, "warn").mockImplementation(() => {});
	using host = setup();
	host.state.agent = agent;
	host.state.failures = 2;
	const outbox = host.open();
	outbox.add(agent, "result");
	await until(() => host.waiting().length === 0);
	expect(host.sent).toEqual(["result"]);
	outbox.stop();
	warn.mockRestore();
});

test("finds the same conversation in a new terminal, and never another agent", () => {
	const store = (...agents: TerminalAgentBinding[]) => ({
		getChatOrTerminalAgent: (id: string) =>
			agents.find(({ terminalId }) => terminalId === id),
		listByWorkspace: () => agents,
	});
	const resumed = {
		...agent,
		terminalId: "new",
		launchId: undefined,
		startedAt: 9,
	};
	expect(findRecipient(store(resumed), agent)).toEqual(resumed);
	const other = { ...agent, agentSessionId: "other", startedAt: 9 };
	expect(findRecipient(store(other), agent)).toBeUndefined();
	expect(findRecipient(store({ ...agent, endedAt: 2 }), agent)).toBeUndefined();
});

test("tells the agent not to restart work that the user stopped", () => {
	const run = { id: "id", name: "Run", stopReason: null };
	expect(noticeText({ ...run, status: "canceled" })).toContain(
		"Do not start it again",
	);
	expect(noticeText({ ...run, status: "declined" })).toContain(
		"Do not start it",
	);
	expect(noticeText({ ...run, status: "interrupted" })).toContain("run_resume");
});

test("says who canceled a run, and that an approved proposal changed", () => {
	const run = { id: "id", name: "Run", stopReason: null };
	const canceled = { ...run, status: "canceled" as const };
	expect(noticeText({ ...canceled, canceledBy: "user" })).toContain(
		"canceled by the user",
	);
	expect(noticeText({ ...canceled, canceledBy: "agent" })).toContain(
		"canceled by another agent",
	);
	expect(noticeText({ ...run, status: "edited" })).toContain(
		"changed the settings",
	);
});
