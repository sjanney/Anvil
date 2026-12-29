import { beforeEach, expect, mock, test } from "bun:test";
import { createWorkspaceStore } from "@superset/panes";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import {
	type ChatComposerTarget,
	useChatComposerStore,
} from "../../../../stores/chatComposerStore";
import { addToChat } from "./addToChat";

const WORKSPACE = "ws1";
const composer = () => ({
	addFiles: mock(() => {}),
	addQuote: mock(() => {}),
	reveal: mock(() => {}),
});
const add = (chat: ChatComposerTarget) => chat.addQuote("code");
const paneStore = (...kinds: string[]) => {
	const store = createWorkspaceStore<PaneViewerData>();
	for (const kind of kinds)
		store.getState().addTab({
			panes: [{ kind, data: { filePath: "/a.ts", mode: "editor" } }],
		});
	return store;
};
const noNewChat = () => {
	throw new Error("opened a new chat");
};

beforeEach(() => useChatComposerStore.setState({ composers: {}, waiting: {} }));

test("adds to the mounted chat and shows it", async () => {
	const chat = composer();
	useChatComposerStore.getState().register("a", WORKSPACE, chat);
	await addToChat({
		workspaceId: WORKSPACE,
		areas: [],
		openNewChat: noNewChat,
		add,
	});
	expect(chat.addQuote).toHaveBeenCalledTimes(1);
	expect(chat.reveal).toHaveBeenCalledTimes(1);
});

test("shows a chat tab that has not loaded, and adds once it does", async () => {
	const store = paneStore("chat-v3", "terminal");
	const reveal = mock(() => {});
	await addToChat({
		workspaceId: WORKSPACE,
		areas: [{ store: paneStore("terminal") }, { store, reveal }],
		openNewChat: noNewChat,
		add,
	});
	expect(store.getState().getActivePane()?.pane.kind).toBe("chat-v3");
	expect(reveal).toHaveBeenCalledTimes(1);

	const { register } = useChatComposerStore.getState();
	const [elsewhere, chat, later] = [composer(), composer(), composer()];
	register("other", "ws2", elsewhere);
	register("a", WORKSPACE, chat);
	register("b", WORKSPACE, later);
	expect(elsewhere.addQuote).not.toHaveBeenCalled();
	expect(chat.addQuote).toHaveBeenCalledTimes(1);
	expect(later.addQuote).not.toHaveBeenCalled();
});

test("opens a new chat when there is none, and forgets when it cannot", async () => {
	const { register } = useChatComposerStore.getState();
	const input = { workspaceId: WORKSPACE, areas: [], add };
	await addToChat({ ...input, openNewChat: async () => null });
	const unrelated = composer();
	register("a", WORKSPACE, unrelated);
	expect(unrelated.addQuote).not.toHaveBeenCalled();
	useChatComposerStore.getState().unregister("a");

	await addToChat({ ...input, openNewChat: async () => ({}) });
	const opened = composer();
	register("b", WORKSPACE, opened);
	expect(opened.addQuote).toHaveBeenCalledTimes(1);
});
