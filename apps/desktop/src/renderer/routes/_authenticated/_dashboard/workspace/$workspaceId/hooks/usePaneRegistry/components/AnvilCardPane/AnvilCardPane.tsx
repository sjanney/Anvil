import type { RendererContext } from "@superset/panes";
import { AnvilChatCard } from "renderer/routes/_authenticated/_dashboard/components/AnvilChatCard";
import type { AnvilCardPaneData, PaneViewerData } from "../../../../types";
import { useChatQuote } from "../../stores/chatQuoteStore";
import { useOpenAnvilCard } from "../ChatPane/hooks/useOpenAnvilCard";

export function AnvilCardPane({
	data,
	store,
	workspaceId,
}: {
	data: AnvilCardPaneData;
	store: RendererContext<PaneViewerData>["store"];
	workspaceId: string;
}) {
	const quote = useChatQuote(data.chatSessionId);
	const openCard = useOpenAnvilCard(store);
	return (
		<div className="h-full w-full min-w-0 overflow-y-auto p-3">
			<AnvilChatCard
				source={data.source}
				scope={data.scope}
				workspaceId={workspaceId}
				chatSessionId={data.chatSessionId}
				onQuote={quote}
				onOpenCard={(card) =>
					openCard({ ...data, source: JSON.stringify(card, null, 2) })
				}
				fallback={null}
			/>
		</div>
	);
}
