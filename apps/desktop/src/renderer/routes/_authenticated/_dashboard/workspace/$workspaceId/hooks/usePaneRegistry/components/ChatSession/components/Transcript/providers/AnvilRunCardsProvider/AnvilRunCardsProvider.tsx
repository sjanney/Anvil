import { createContext, useContext } from "react";

interface AnvilRunCards {
	/** The tool call that shows each run. */
	owners: ReadonlyMap<string, string>;
	/** The runs to compare under a turn's last run card. */
	comparisons: ReadonlyMap<string, readonly string[]>;
}

const AnvilRunCardsContext = createContext<AnvilRunCards>({
	owners: new Map(),
	comparisons: new Map(),
});

export const AnvilRunCardsProvider = AnvilRunCardsContext.Provider;

export function useAnvilRunCards(): AnvilRunCards {
	return useContext(AnvilRunCardsContext);
}
