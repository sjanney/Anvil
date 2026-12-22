import type { SessionClient } from "@superset/chat/client";
import { QueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { anvilDemoClient } from "renderer/lib/anvil-demo/client";
import {
	DEMO_WORKSPACE_ID,
	DEMO_WORKSPACE_NAME,
} from "renderer/lib/anvil-demo/fixtures";
import { PageHeader } from "renderer/routes/_authenticated/_dashboard/components/PageHeader";
import { WorkspaceProvider } from "../../../providers/WorkspaceProvider";
import { SessionView } from "../../hooks/usePaneRegistry/components/ChatSession/components/SessionView";

export function DemoSessionBinding({
	client,
	hasHeader = true,
}: {
	client: SessionClient;
	/** False in a pane that has its own header. */
	hasHeader?: boolean;
}) {
	const [queryClient] = useState(
		() => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
	);
	return (
		<WorkspaceProvider
			localClient={{ trpcClient: anvilDemoClient, queryClient }}
			workspace={{
				id: DEMO_WORKSPACE_ID,
				name: DEMO_WORKSPACE_NAME,
				type: "session",
				organizationId: "demo",
				hostId: "demo",
				projectId: null,
				branch: "",
				taskId: null,
				createdByUserId: "demo",
				createdAt: new Date(0),
				updatedAt: new Date(0),
			}}
		>
			<div className="flex h-full min-h-0 w-full flex-col">
				{hasHeader && (
					<PageHeader
						start={
							<span className="truncate font-medium text-sm">
								{DEMO_WORKSPACE_NAME}
							</span>
						}
					/>
				)}
				<div className="min-h-0 flex-1">
					<SessionView
						client={client}
						agentLabel="Claude Code"
						presetId="claude"
						chatKey={client.sessionId}
						draftKey={client.sessionId}
						workspaceId={DEMO_WORKSPACE_ID}
						pendingPrompts={[]}
						onPendingPromptsSent={() => {}}
						persistDraft={false}
						isActive
					/>
				</div>
			</div>
		</WorkspaceProvider>
	);
}
