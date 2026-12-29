import { Trans } from "@lingui/react/macro";
import { SpinningIcon } from "@superset/ui/atoms/SpinningIcon";
import { LuLoaderCircle } from "react-icons/lu";
import { DEMO_WORKSPACE_ID } from "renderer/lib/anvil-demo/fixtures";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";
import { DemoSessionBinding } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/components/DemoSessionBinding";
import { WorkspaceProvider } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { WorkerChat } from "./components/WorkerChat";
import { WorkerTerminal } from "./components/WorkerTerminal";

/** The live chat or terminal of one worker. */
export function WorkerSession({
	workspaceId,
	terminalId,
	chatSessionId,
}: {
	workspaceId: string;
	terminalId: string;
	chatSessionId: string | null;
}) {
	const { workspaces, isReady } = useHostWorkspaces();
	const demoChat = useAnvilDemoStore((state) => state.demo?.chat);
	if (demoChat && workspaceId === DEMO_WORKSPACE_ID)
		return <DemoSessionBinding client={demoChat} hasHeader={false} />;
	const workspace = workspaces.find(({ id }) => id === workspaceId);
	if (!workspace)
		return (
			<div className="flex h-full items-center justify-center px-6 text-center text-muted-foreground text-sm">
				{isReady ? (
					<Trans>This workspace isn't on a host this app can reach.</Trans>
				) : (
					<SpinningIcon icon={LuLoaderCircle} className="size-5 animate-spin" />
				)}
			</div>
		);
	return (
		<WorkspaceProvider key={workspace.id} workspace={workspace}>
			{chatSessionId ? (
				<WorkerChat workspaceId={workspaceId} sessionId={chatSessionId} />
			) : (
				<WorkerTerminal workspaceId={workspaceId} terminalId={terminalId} />
			)}
		</WorkspaceProvider>
	);
}
