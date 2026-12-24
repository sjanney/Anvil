import type { Box } from "renderer/lib/smooth-motion";
import { create } from "zustand";

/** What the New chat page looked like when a prompt was sent, for the motion into the chat. */
export interface ChatLaunch {
	workspaceId: string;
	prompt: string;
	/** A copy of the page, without the parts that travel. */
	page: HTMLElement;
	from: { composer: Box; text: Box; mark: Box | null };
	/** The composer of the chat is on screen. */
	hasArrived: boolean;
}

interface ChatLaunchState {
	launch: ChatLaunch | null;
	/** Where a chat composer was when it left the screen. */
	lastComposer: { box: Box; at: number } | null;
	begin: (launch: Omit<ChatLaunch, "hasArrived">) => void;
	arrive: (workspaceId: string) => void;
	end: (workspaceId: string) => void;
	leave: (box: Box, at: number) => void;
}

export const useChatLaunchStore = create<ChatLaunchState>((set) => ({
	launch: null,
	lastComposer: null,
	begin: (launch) => set({ launch: { ...launch, hasArrived: false } }),
	arrive: (workspaceId) =>
		set((state) =>
			state.launch?.workspaceId === workspaceId && !state.launch.hasArrived
				? { launch: { ...state.launch, hasArrived: true } }
				: state,
		),
	end: (workspaceId) =>
		set((state) =>
			state.launch?.workspaceId === workspaceId ? { launch: null } : state,
		),
	leave: (box, at) => set({ lastComposer: { box, at } }),
}));

const RECENT_MS = 400;

/** The place of the chat composer that this screen replaces, if there was one. */
export function recentChatComposer(now: number): Box | null {
	const { lastComposer } = useChatLaunchStore.getState();
	return lastComposer && now - lastComposer.at <= RECENT_MS
		? lastComposer.box
		: null;
}
