import type { UserContent } from "@superset/chat/protocol";
import { SessionView } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/SessionView";
import { useSessionClient } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/hooks/useSessionClient";

const NO_PROMPTS: UserContent[][] = [];
const noop = () => {};

/** Takes its session by ID, because several workers can share the checkout of the lead. */
export function WorkerChat({
	workspaceId,
	sessionId,
}: {
	workspaceId: string;
	sessionId: string;
}) {
	const { client } = useSessionClient(sessionId);
	return (
		client && (
			<SessionView
				client={client}
				chatKey={sessionId}
				draftKey={`team:${sessionId}`}
				workspaceId={workspaceId}
				isActive
				pendingPrompts={NO_PROMPTS}
				onPendingPromptsSent={noop}
			/>
		)
	);
}
