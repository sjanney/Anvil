import { Database } from "bun:sqlite";
import { expect, spyOn, test } from "bun:test";
import { resolve } from "node:path";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import {
	AgentOutbox,
	deliveryState,
	findRecipient,
	noticeText,
} from "./notify-agent";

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
	/** How each turn that a message starts leaves the agent. */
	const turns: (() => TerminalAgentBinding)[] = [];
	const host = { state, turns };
	const open = () =>
		new AgentOutbox(db as unknown as HostDb, {
			getAgent: () => state.agent,
			send: async (_, text) => {
				if (state.failures-- > 0) throw new Error("not ready");
				sent.push(text);
				host.state.agent = host.turns.shift()?.() ?? ended("Stop");
			},
			pollMs: 1,
			turnRetryMs: 1,
		});
	const waiting = () => db.select().from(schema.anvilAgentMessages).all();
	return {
		...host,
		sent,
		open,
		waiting,
		[Symbol.dispose]: () => sqlite.close(),
	};
}

/** Later than any message, because the clock may not have moved since. */
const ended = (lastEventType: string): TerminalAgentBinding => ({
	...agent,
	lastEventType,
	lastEventAt: Date.now() + 1,
});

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

test("sends a message again after a usage limit, also after a restart", async () => {
	using host = setup();
	host.state.agent = agent;
	host.turns.push(() => ended("Failed"));
	const before = host.open();
	before.add(agent, "result");
	await until(() => host.sent.length === 1);
	before.stop();
	expect(host.waiting()).toHaveLength(1);

	const after = host.open();
	await until(() => host.waiting().length === 0);
	expect(host.sent).toHaveLength(2);
	expect(host.sent[1]).toStartWith("[Anvil] Your last turn ended in an error");
	expect(host.sent[1]).toEndWith("result");
	after.stop();
});

test("sends a message once while its turn lasts, and new ones after it", async () => {
	using host = setup();
	host.state.agent = agent;
	host.turns.push(() => ended("Start"));
	const outbox = host.open();
	outbox.add(agent, "one");
	await until(() => host.sent.length === 1);
	outbox.add(agent, "two");
	await Bun.sleep(10);
	expect(host.sent).toEqual(["one"]);
	host.state.agent = ended("Stop");
	await until(() => host.waiting().length === 0);
	expect(host.sent).toEqual(["one", "two"]);
	outbox.stop();
});

test("tells from the agent's last event what became of a message", () => {
	const state = (
		lastEventType: string,
		lastEventAt: number,
		{ failedAt, now = 200 }: { failedAt?: number; now?: number } = {},
	) =>
		deliveryState(
			{ ...agent, lastEventType, lastEventAt },
			{ sentAt: 100, failures: 0, failedAt },
			now,
		);
	expect(state("Stop", 50)).toBe("working");
	expect(state("Start", 150)).toBe("working");
	expect(state("Stop", 150)).toBe("done");
	expect(state("Failed", 150)).toBe("failed");
	expect(state("Attached", 150)).toBe("cut off");
	// An agent that never reports its turns.
	expect(state("Stop", 50, { now: 100 + 10 * 60_000 })).toBe("done");
	// The user looked at the workspace, which clears the failure.
	expect(state("Stop", 150, { failedAt: 150 })).toBe("failed");
	expect(state("Stop", 180, { failedAt: 150 })).toBe("done");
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
