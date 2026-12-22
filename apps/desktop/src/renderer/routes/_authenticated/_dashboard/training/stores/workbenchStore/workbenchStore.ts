import { create } from "zustand";
import { persist } from "zustand/middleware";

export const RUN_LIST_WIDTH = { min: 240, initial: 300, max: 460 };
export const AGENT_PANE_WIDTH = { min: 300, initial: 360, max: 640 };

interface WorkbenchState {
	listWidth: number;
	agentWidth: number;
	isAgentOpen: boolean;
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
			setListWidth: (listWidth) => set({ listWidth }),
			setAgentWidth: (agentWidth) => set({ agentWidth }),
			setAgentOpen: (isAgentOpen) => set({ isAgentOpen }),
		}),
		{ name: "anvil-workbench", version: 1 },
	),
);
