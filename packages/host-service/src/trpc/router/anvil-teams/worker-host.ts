import { statfsSync } from "node:fs";
import { eq } from "drizzle-orm";
import { projects, workspaces } from "../../../db";
import { findRecipient } from "../../../runtime/anvil-runs/notify-agent";
import type { WorkerHost } from "../../../runtime/anvil-teams";
import {
	disposeSessionAndWait,
	isAgentTerminalAlive,
} from "../../../terminal/terminal";
import { resolveHostAgentConfig } from "../../../terminal-agents/agent-config";
import type { TerminalAgentBinding } from "../../../terminal-agents/types";
import type { HostServiceContext } from "../../../types";
import { createCallerFactory } from "../../index";
import { runAgentInWorkspace } from "../agents";
import { cleanupGitOps } from "../workspace-cleanup/git-ops";
import { workspacesRouter } from "../workspaces";

const createWorkspacesCaller = createCallerFactory(workspacesRouter);

function stateOf(agent: TerminalAgentBinding) {
	switch (agent.lastEventType) {
		case "PermissionRequest":
			return "needs_input";
		case "Stop":
		case "Failed":
			return agent.subagents?.length ||
				agent.backgroundTasks?.length ||
				agent.queuedPrompts
				? "working"
				: "idle";
		default:
			return "working";
	}
}

/** Runs team workers as normal agents in normal workspaces. */
export function createWorkerHost(ctx: HostServiceContext): WorkerHost {
	const store = ctx.terminalAgentStore;
	return {
		hasAgent: (agent) => resolveHostAgentConfig(ctx.db, agent) !== null,
		async createWorkspace({ tag, ...input }) {
			const { workspace } = await createWorkspacesCaller(ctx).create({
				...input,
				tags: [tag],
			});
			return { branch: workspace.branch };
		},
		async launch({ terminalId, ...input }) {
			const { chatSessionId } = await runAgentInWorkspace(ctx, input, {
				terminalId,
			});
			return { chatSessionId };
		},
		async status({ terminalId, workspaceId, agentSessionId }) {
			const bound = store.getChatOrTerminalAgent(terminalId);
			const agent =
				bound?.endedAt === undefined
					? bound
					: agentSessionId
						? findRecipient(store, { ...bound, agentSessionId })
						: undefined;
			if (agent) return { state: stateOf(agent), agent };
			if (bound) return { state: "gone" };
			const isAlive = await isAgentTerminalAlive({
				terminalId,
				workspaceId,
				db: ctx.db,
				eventBus: ctx.eventBus,
			});
			return { state: isAlive ? "working" : "gone" };
		},
		async stop({ terminalId, chatSessionId }) {
			if (chatSessionId) {
				ctx.runtime.chat?.().commands.closeSession({
					sessionId: chatSessionId,
					userClosed: true,
				});
				return;
			}
			store.markTerminalDisposed(terminalId);
			await disposeSessionAndWait(terminalId, ctx.db);
		},
		async hasUncommittedFiles(workspaceId) {
			const workspace = ctx.db
				.select({ path: workspaces.worktreePath })
				.from(workspaces)
				.where(eq(workspaces.id, workspaceId))
				.get();
			if (!workspace) return false;
			const { hasChanges } = await cleanupGitOps.readWorktreeState({
				worktreePath: workspace.path,
				gitEnv: await cleanupGitOps.resolveGitEnv(ctx, workspace.path),
			});
			return hasChanges;
		},
		freeBytes(projectId) {
			const path = ctx.db
				.select({ path: projects.repoPath })
				.from(projects)
				.where(eq(projects.id, projectId))
				.get()?.path;
			if (!path) return null;
			try {
				const { bavail, bsize } = statfsSync(path);
				return bavail * bsize;
			} catch {
				return null;
			}
		},
	};
}
