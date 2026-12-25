import { Trans, useLingui } from "@lingui/react/macro";
import type { UserContent } from "@superset/chat/protocol";
import { SpinningIcon } from "@superset/ui/atoms/SpinningIcon";
import { Button } from "@superset/ui/button";
import { useNavigate } from "@tanstack/react-router";
import { LuLoaderCircle, LuMaximize2, LuPanelRight } from "react-icons/lu";
import { DEMO_WORKSPACE_ID } from "renderer/lib/anvil-demo/fixtures";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";
import { PageHeader } from "renderer/routes/_authenticated/_dashboard/components/PageHeader";
import { WorkspaceChat } from "renderer/routes/_authenticated/_dashboard/components/WorkspaceChat";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { DemoSessionBinding } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/components/DemoSessionBinding";
import { WorkspaceProvider } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { AgentStart, type AgentSuggestion } from "./components/AgentStart";

interface RunAgentPaneProps {
	/** The workspace whose chat works on this page's run. Null when no agent has worked on it. */
	workspaceId: string | null;
	isStarting: boolean;
	/** The chat of another page is starting, so this one cannot start yet. */
	isBusy: boolean;
	suggestions: AgentSuggestion[];
	pendingPrompts: UserContent[][];
	onPendingPromptsSent: () => void;
	/** Starts a chat with a question about this page. */
	onAsk: (question: string) => void;
	onClose: () => void;
}

export function RunAgentPane({
	workspaceId,
	isStarting,
	isBusy,
	suggestions,
	pendingPrompts,
	onPendingPromptsSent,
	onAsk,
	onClose,
}: RunAgentPaneProps) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const { workspaces } = useHostWorkspaces();
	const demoChat = useAnvilDemoStore((state) => state.demo?.chat);
	const workspace = workspaces.find(({ id }) => id === workspaceId);
	const isDemoChat = !!demoChat && workspaceId === DEMO_WORKSPACE_ID;
	const hasChat = isDemoChat || !!workspace;
	return (
		<aside
			aria-label={t({ message: "Agent", context: "training run chat" })}
			className="flex h-full min-w-0 flex-col bg-background"
		>
			<PageHeader
				as="div"
				className="border-border border-b"
				contentClassName="gap-1 pr-2 pl-3.5"
			>
				<h2 className="min-w-0 flex-1 truncate font-medium text-[13px]">
					{hasChat ? (
						(workspace?.name ?? (
							<Trans context="training run chat">Agent</Trans>
						))
					) : (
						<Trans>New chat</Trans>
					)}
				</h2>
				{hasChat && workspaceId && (
					<Button
						variant="ghost"
						size="icon-xs"
						aria-label={t({ message: "Open workspace" })}
						className="text-muted-foreground"
						onClick={() => void navigateToWorkspace(workspaceId, navigate)}
					>
						<LuMaximize2 aria-hidden className="size-3.5" />
					</Button>
				)}
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label={t`Hide the agent`}
					className="text-muted-foreground"
					onClick={onClose}
				>
					<LuPanelRight aria-hidden className="size-4" />
				</Button>
			</PageHeader>
			<div className="relative flex min-h-0 flex-1 flex-col">
				{isDemoChat ? (
					<DemoSessionBinding client={demoChat} hasHeader={false} />
				) : workspace ? (
					<WorkspaceProvider key={workspace.id} workspace={workspace}>
						<WorkspaceChat
							workspaceId={workspace.id}
							pendingPrompts={pendingPrompts}
							onPendingPromptsSent={onPendingPromptsSent}
						/>
					</WorkspaceProvider>
				) : isStarting ? (
					<div className="flex h-full items-center justify-center gap-2 text-[13px] text-muted-foreground">
						<SpinningIcon
							icon={LuLoaderCircle}
							className="size-4 animate-spin"
						/>
						<Trans>Starting the agent</Trans>
					</div>
				) : (
					<AgentStart suggestions={suggestions} isBusy={isBusy} onAsk={onAsk} />
				)}
			</div>
		</aside>
	);
}
