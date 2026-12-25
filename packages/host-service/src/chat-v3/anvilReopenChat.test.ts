import { expect, spyOn, test } from "bun:test";
import type { ChatRuntime } from "@superset/chat-runtime";
import type { TerminalAgentBinding } from "../terminal-agents/types";
import { createChatReopener } from "./anvilReopenChat";

const agent = (chatSessionId?: string) =>
	({ terminalId: "terminal", chatSessionId }) as TerminalAgentBinding;

const row = (sessionId: string, change: object = {}) => ({
	sessionId,
	scopeId: "workspace",
	harness: "claude-acp",
	harnessSessionId: "conversation",
	closedAt: null as number | null,
	...change,
});

function setup(
	rows: ReturnType<typeof row>[],
	options: { live?: string; offered?: string; startMs?: number } = {},
) {
	const started: string[] = [];
	const chat = {
		sessions: {
			get: (id: string) => rows.find((r) => r.sessionId === id) ?? null,
			listByScope: () => rows,
		},
		live: {
			get: (id: string) =>
				id === options.live ? { state: { status: "idle" } } : null,
		},
	} as unknown as ChatRuntime;
	const reopen = createChatReopener({
		chat: () => chat,
		isOffered: (id) => id === options.offered,
		restart: async ({ sessionId }, terminalId) => {
			started.push(`${sessionId} in ${terminalId}`);
			throw new Error("no agent");
		},
		startMs: options.startMs ?? 0,
	});
	return { reopen, started };
}

test("opens the chat of an idle agent once, also if that fails", () => {
	const warn = spyOn(console, "warn").mockImplementation(() => {});
	const { reopen, started } = setup([row("chat")]);
	reopen(agent("chat"));
	reopen(agent("chat"));
	expect(started).toEqual(["chat in terminal"]);
	warn.mockRestore();
});

test("leaves a chat that is closed, offered, unknown or taken over", () => {
	for (const { reopen, started } of [
		setup([row("chat", { closedAt: 5 })]),
		setup([row("chat")], { offered: "chat" }),
		setup([]),
		setup([row("chat"), row("newer")], { live: "newer" }),
	]) {
		reopen(agent("chat"));
		expect(started).toEqual([]);
	}
	const { reopen, started } = setup([row("chat")]);
	reopen(agent());
	expect(started).toEqual([]);
});

test("lets the window open its own chats first", () => {
	const { reopen, started } = setup([row("chat")], { startMs: 60_000 });
	reopen(agent("chat"));
	expect(started).toEqual([]);
});
