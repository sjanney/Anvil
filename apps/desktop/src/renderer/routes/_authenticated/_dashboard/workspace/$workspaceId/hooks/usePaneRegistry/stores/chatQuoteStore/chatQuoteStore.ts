import { useEffect } from "react";
import { create } from "zustand";

type Quote = (text: string) => void;

const useChatQuoteStore = create<{ targets: ReadonlyMap<string, Quote> }>(
	() => ({ targets: new Map() }),
);

/** Lets cards add text to the composer of an open chat. */
export function useChatQuoteTarget(chatSessionId: string, quote: Quote) {
	useEffect(() => {
		useChatQuoteStore.setState(({ targets }) => ({
			targets: new Map(targets).set(chatSessionId, quote),
		}));
		return () =>
			useChatQuoteStore.setState(({ targets }) => {
				if (targets.get(chatSessionId) !== quote) return { targets };
				const next = new Map(targets);
				next.delete(chatSessionId);
				return { targets: next };
			});
	}, [chatSessionId, quote]);
}

/** Undefined while that chat is not open. */
export function useChatQuote(chatSessionId: string | undefined) {
	return useChatQuoteStore(({ targets }) =>
		chatSessionId ? targets.get(chatSessionId) : undefined,
	);
}
