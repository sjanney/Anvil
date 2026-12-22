import { Skeleton } from "@superset/ui/skeleton";
import { cn } from "@superset/ui/utils";
import { AnvilChatCard } from "renderer/routes/_authenticated/_dashboard/components/AnvilChatCard";
import { useIsCodeFenceIncomplete } from "streamdown";
import { useChatQuote } from "../../../../../../stores/chatQuoteStore";
import { useOpenAnvilCardPane } from "../../../../providers/AnvilCardPaneProvider";
import { useChatPaneActions } from "../../../../providers/ChatPaneActionsProvider";
import { useMessageScope } from "../../../../providers/MessageScopeProvider";
import { CODE_CARD_CLASSNAME } from "../../constants";
import type { Fence } from "../../utils/fencedCode";
import { PlainCodeBlock } from "../PlainCodeBlock";

/** An Anvil card draws when its block is complete. A block that is not a card stays code. */
export function AnvilCardBlock({
	fence,
	text,
}: {
	fence: Fence;
	text: string;
}) {
	const isIncomplete = useIsCodeFenceIncomplete();
	const { sessionId, workspaceId } = useChatPaneActions();
	const scope = useMessageScope();
	const openPane = useOpenAnvilCardPane();
	const quote = useChatQuote(sessionId);
	const code = (
		<PlainCodeBlock fence={{ ...fence, language: "json" }} text={text} />
	);
	// Only an agent can offer a card, so one that a user pastes stays code.
	if (!scope) return code;
	if (isIncomplete)
		return (
			<div className={cn("mb-2 p-3", CODE_CARD_CLASSNAME)}>
				<Skeleton className="h-40 w-full" />
			</div>
		);
	return (
		<AnvilChatCard
			source={text}
			scope={scope}
			workspaceId={workspaceId}
			chatSessionId={sessionId}
			onQuote={quote}
			onPin={
				openPane &&
				(() => openPane({ source: text, scope, chatSessionId: sessionId }))
			}
			onOpenCard={
				openPane &&
				((card) =>
					openPane({
						source: JSON.stringify(card, null, 2),
						scope,
						chatSessionId: sessionId,
					}))
			}
			fallback={code}
		/>
	);
}
