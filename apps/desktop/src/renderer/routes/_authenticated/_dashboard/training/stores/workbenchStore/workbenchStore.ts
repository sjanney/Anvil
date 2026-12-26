import { create } from "zustand";
import { persist } from "zustand/middleware";
import { isSameFilter, type SavedFilter } from "../../utils/savedFilter";

export const RUN_LIST_WIDTH = { min: 240, initial: 300, max: 460 };
export const AGENT_PANE_WIDTH = { min: 300, initial: 360, max: 640 };
export const MAX_LINKED_CHATS = 50;

interface WorkbenchState {
	listWidth: number;
	agentWidth: number;
	isAgentOpen: boolean;
	/** The chat started on a page, by the address of the page. The newest is last. */
	chats: Record<string, string>;
	/** Filters of the runs list that the person kept, the oldest first. */
	savedFilters: SavedFilter[];
	saveFilter: (filter: SavedFilter) => void;
	removeFilter: (filter: SavedFilter) => void;
	linkChat: (pageKey: string, workspaceId: string) => void;
	setListWidth: (width: number) => void;
	setAgentWidth: (width: number) => void;
	setAgentOpen: (isOpen: boolean) => void;
}

/** How the runs, the open run and the agent share the window. */
export const useWorkbenchStore = create<WorkbenchState>()(
	persist(
		(set) => ({
			listWidth: RUN_LIST_WIDTH.initial,
			agentWidth: AGENT_PANE_WIDTH.initial,
			isAgentOpen: true,
			chats: {},
			savedFilters: [],
			saveFilter: (filter) =>
				set(({ savedFilters }) => ({
					savedFilters: [
						...savedFilters.filter((saved) => !isSameFilter(saved, filter)),
						filter,
					],
				})),
			removeFilter: (filter) =>
				set(({ savedFilters }) => ({
					savedFilters: savedFilters.filter(
						(saved) => !isSameFilter(saved, filter),
					),
				})),
			linkChat: (pageKey, workspaceId) =>
				set(({ chats: { [pageKey]: _, ...others } }) => ({
					chats: Object.fromEntries(
						[...Object.entries(others), [pageKey, workspaceId]].slice(
							-MAX_LINKED_CHATS,
						),
					),
				})),
			setListWidth: (listWidth) => set({ listWidth }),
			setAgentWidth: (agentWidth) => set({ agentWidth }),
			setAgentOpen: (isAgentOpen) => set({ isAgentOpen }),
		}),
		{ name: "anvil-workbench", version: 1 },
	),
);
