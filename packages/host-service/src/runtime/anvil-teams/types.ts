import type { TerminalAgentBinding } from "../../terminal-agents/types";

export interface Worker {
	workspaceId: string;
	terminalId: string;
	chatSessionId: string | null;
	agentSessionId: string | null;
}

export type WorkerState = "working" | "needs_input" | "idle" | "gone";

export interface WorkerStatus {
	state: WorkerState;
	/** Absent for an agent that does not report its turns. */
	agent?: TerminalAgentBinding;
}

export interface WorkerHost {
	hasAgent(agent: string): boolean;
	/** Returns the workspace that already has this ID, if there is one. */
	createWorkspace(input: {
		id: string;
		projectId: string;
		name: string;
		baseBranch?: string;
		tag: string;
	}): Promise<{ branch: string }>;
	launch(input: {
		terminalId: string;
		workspaceId: string;
		agent: string;
		model?: string;
		effort?: string;
		surface: "chat" | "terminal";
		prompt: string;
	}): Promise<{ chatSessionId?: string }>;
	status(worker: Worker): Promise<WorkerStatus>;
	stop(worker: Worker): Promise<void>;
	hasUncommittedFiles(workspaceId: string): Promise<boolean>;
	freeBytes(projectId: string): number | null;
}
