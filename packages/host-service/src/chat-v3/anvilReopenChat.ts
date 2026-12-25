import type { ChatRuntime } from "@superset/chat-runtime";
import type { TerminalAgentBinding } from "../terminal-agents/types";
import { conversationChat } from "../trpc/router/sessions/session-service";

/** The window opens its own chats first, right after a start. */
const START_MS = 60_000;

type StoredChat = NonNullable<ReturnType<ChatRuntime["sessions"]["get"]>>;

/**
 * Opens the chat of an idle agent that has a message but no process, as after a
 * restart. It tries each chat once, and leaves a chat that somebody closed.
 */
export function createChatReopener(options: {
	chat: () => ChatRuntime | null;
	/** Anvil asks the user about this chat, so it waits for the answer. */
	isOffered: (sessionId: string) => boolean;
	restart: (chat: StoredChat, terminalId: string) => Promise<unknown>;
	startMs?: number;
}) {
	const opensAt = Date.now() + (options.startMs ?? START_MS);
	const tried = new Set<string>();
	return ({ chatSessionId, terminalId }: TerminalAgentBinding) => {
		if (!chatSessionId || tried.has(chatSessionId) || Date.now() < opensAt)
			return;
		if (options.isOffered(chatSessionId)) return;
		const chat = options.chat();
		const stored = chat?.sessions.get(chatSessionId);
		tried.add(chatSessionId);
		if (!chat || !stored || stored.closedAt) return;
		// Another chat may have taken over the conversation.
		if (conversationChat(chat, stored).sessionId !== chatSessionId) return;
		options.restart(stored, terminalId).catch((error) => {
			console.warn("[anvil-runs] could not open the chat of an agent:", error);
		});
	};
}
