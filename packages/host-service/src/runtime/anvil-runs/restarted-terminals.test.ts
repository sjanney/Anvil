import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { resolve } from "node:path";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import {
	CutTerminalAgents,
	createTerminalAgentReopener,
} from "./restarted-terminals";

let sqlite: Database;
let db: HostDb;
beforeEach(() => {
	sqlite = new Database(":memory:");
	const opened = drizzle(sqlite, { schema });
	runMigrations(opened, resolve(import.meta.dir, "../../../drizzle"));
	sqlite.exec("PRAGMA foreign_keys = OFF");
	db = opened as unknown as HostDb;
});
afterEach(() => sqlite.close());

function lost(
	terminalId: string,
	change: Partial<typeof schema.terminalAgentBindings.$inferInsert> = {},
) {
	db.insert(schema.terminalAgentBindings)
		.values({
			terminalId,
			workspaceId: "workspace",
			agentId: "claude",
			agentSessionId: `${terminalId}-conversation`,
			startedAt: 1,
			lastEventAt: 5,
			lastEventType: "Start",
			endedAt: Date.now() + 1_000,
			endReason: "terminal-exited",
			...change,
		})
		.run();
}

const agent = (terminalId: string, change: object = {}) =>
	({
		terminalId,
		workspaceId: "workspace",
		agentId: "claude",
		agentSessionId: `${terminalId}-conversation`,
		...change,
	}) as TerminalAgentBinding;

function reopener(startMs = 0) {
	const started: string[] = [];
	const reopen = createTerminalAgentReopener({
		db,
		startMs,
		resume: async ({ terminalId }) => {
			started.push(terminalId);
			throw new Error("no agent");
		},
	});
	return { reopen, started };
}

test("starts the agent of a lost terminal once, also if that fails", () => {
	const warn = spyOn(console, "warn").mockImplementation(() => {});
	lost("gone");
	const { reopen, started } = reopener();
	reopen(agent("gone"));
	reopen(agent("gone"));
	expect(started).toEqual(["gone"]);

	const early = reopener(60_000);
	early.reopen(agent("gone"));
	expect(early.started).toEqual([]);
	warn.mockRestore();
});

test("follows an agent that already moved to another terminal", () => {
	const warn = spyOn(console, "warn").mockImplementation(() => {});
	lost("first", { endReason: "resumed", resumedIntoTerminalId: "second" });
	lost("second", { agentSessionId: "first-conversation" });
	const { reopen, started } = reopener();
	reopen(agent("first"));
	expect(started).toEqual(["second"]);
	warn.mockRestore();
});

test("leaves an agent that is closed, live, in a chat, or has a new conversation", () => {
	lost("closed", { endReason: "disposed" });
	lost("quit", { endReason: "detached" });
	lost("live", { endedAt: null, endReason: null });
	lost("other", { agentSessionId: "new-conversation" });
	lost("chat");
	const { reopen, started } = reopener();
	for (const id of ["closed", "quit", "live", "other", "unknown"])
		reopen(agent(id));
	reopen(agent("chat", { chatSessionId: "chat" }));
	expect(started).toEqual([]);
});

test("sends one message to each agent that the restart cut off", () => {
	const live = new Map([
		["waits", "Attached"],
		["prompted", "Start"],
	]);
	const sent: string[] = [];
	const cut = new CutTerminalAgents({
		db,
		findLive: ({ terminalId }) =>
			live.has(terminalId)
				? agent(terminalId, { lastEventType: live.get(terminalId) })
				: undefined,
		textFor: ({ harnessSessionId, cutAt }, restartedAt) =>
			harnessSessionId === "no-experiment-conversation"
				? null
				: `${harnessSessionId} ${cutAt} ${restartedAt <= Date.now()}`,
		send: (_, text) => sent.push(text),
	});
	lost("gone");
	lost("waits", { endReason: "resumed" });
	lost("prompted", { endReason: "resumed" });
	lost("no-experiment");
	lost("idle", { lastEventType: "Stop" });
	lost("closed", { endReason: "disposed" });
	lost("last-week", { endedAt: 10 });
	cut.check();
	cut.check();
	cut.stop();
	expect(sent.sort()).toEqual([
		"gone-conversation 5 true",
		"waits-conversation 5 true",
	]);
});
