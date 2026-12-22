import { createContext, type ReactNode, useContext } from "react";

export interface RunAgent {
	/** Sends a prompt to the agent beside the page, or opens a chat when the window has no room for it. */
	ask: (prompt: string) => void;
	isStarting: boolean;
	/** Null when the window has no room for the agent. */
	pane: { isOpen: boolean; setOpen: (isOpen: boolean) => void } | null;
}

const RunAgentContext = createContext<RunAgent | null>(null);

export function RunAgentProvider({
	agent,
	children,
}: {
	agent: RunAgent;
	children: ReactNode;
}) {
	return (
		<RunAgentContext.Provider value={agent}>
			{children}
		</RunAgentContext.Provider>
	);
}

export function useRunAgent(): RunAgent {
	const agent = useContext(RunAgentContext);
	if (!agent) throw new Error("useRunAgent needs a RunAgentProvider");
	return agent;
}
