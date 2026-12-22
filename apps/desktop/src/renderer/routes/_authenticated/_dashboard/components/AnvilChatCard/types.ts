import type { ChatCard } from "@anvil/core";

/** What the surface around a card can do for it. */
export interface ChatCardChrome {
	/** The code that the agent wrote. */
	source: string;
	/** Absent where no pane can open beside the chat. */
	onPin?: (() => void) | undefined;
	/** Absent where no chat can take a question. */
	onQuote?: ((text: string) => void) | undefined;
	onOpenCard?: ((card: ChatCard) => void) | undefined;
}
