import type { WorkspaceStore } from "@superset/panes";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { StoreApi } from "zustand/vanilla";
import {
	type ChatComposerTarget,
	lastActiveChatComposer,
	useChatComposerStore,
} from "../../../../stores/chatComposerStore";

interface PaneArea {
	store: StoreApi<WorkspaceStore<PaneViewerData>>;
	reveal?: (() => void) | undefined;
}

/**
 * Adds to the chat used last. A chat in a tab that has not been shown since the
 * app started has no composer yet, so it is shown first. With no chat, a new one opens.
 */
export async function addToChat({
	workspaceId,
	areas,
	openNewChat,
	add,
}: {
	workspaceId: string;
	areas: readonly PaneArea[];
	openNewChat: () => Promise<unknown>;
	add: (chat: ChatComposerTarget) => void;
}): Promise<void> {
	const { composers, addOnMount } = useChatComposerStore.getState();
	const chat = lastActiveChatComposer(composers, workspaceId);
	if (chat) {
		add(chat);
		chat.reveal();
		return;
	}
	const cancel = addOnMount(workspaceId, add);
	for (const { store, reveal } of areas) {
		const pane = store
			.getState()
			.tabs.flatMap((tab) => Object.values(tab.panes))
			.findLast((candidate) => candidate.kind === "chat-v3");
		if (!pane) continue;
		reveal?.();
		store.getState().focusPane(pane.id);
		return;
	}
	if (!(await openNewChat())) cancel();
}
