import { parseChatCard } from "@anvil/core";
import { type ReactNode, useMemo } from "react";
import { AnswersCard } from "./components/AnswersCard";
import { CompareCard } from "./components/CompareCard";
import { DatasetCard } from "./components/DatasetCard";
import { PlanCard } from "./components/PlanCard";
import { SeedsCard } from "./components/SeedsCard";
import type { ChatCardChrome } from "./types";

/** An `anvil-card` block of an agent's reply. Anvil reads the data itself, so the numbers are the recorded ones. */
export function AnvilChatCard({
	scope,
	workspaceId,
	chatSessionId,
	fallback,
	...chrome
}: ChatCardChrome & {
	/** The message that holds the card. */
	scope: string;
	workspaceId?: string | undefined;
	chatSessionId?: string | undefined;
	/** Shown for a block that is not a valid card. */
	fallback: ReactNode;
}) {
	const card = useMemo(() => parseChatCard(chrome.source), [chrome.source]);
	switch (card?.card) {
		case "compare":
			return <CompareCard card={card} chrome={chrome} />;
		case "seeds":
			return <SeedsCard card={card} chrome={chrome} />;
		case "plan":
			return (
				<PlanCard
					card={card}
					chrome={chrome}
					scope={scope}
					chatSessionId={chatSessionId}
				/>
			);
		case "answers":
			return <AnswersCard card={card} chrome={chrome} />;
		case "dataset":
			return (
				<DatasetCard card={card} chrome={chrome} workspaceId={workspaceId} />
			);
		default:
			return fallback;
	}
}
