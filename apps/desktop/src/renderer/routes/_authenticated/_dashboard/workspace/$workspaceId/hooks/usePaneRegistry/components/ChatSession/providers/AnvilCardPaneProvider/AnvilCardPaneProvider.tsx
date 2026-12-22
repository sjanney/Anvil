import { createContext, useContext } from "react";
import type { AnvilCardPaneData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";

export type OpenAnvilCard = (card: AnvilCardPaneData) => void;

const AnvilCardPaneContext = createContext<OpenAnvilCard | undefined>(
	undefined,
);

export const AnvilCardPaneProvider = AnvilCardPaneContext.Provider;

/** Absent where the chat has no panes beside it. */
export function useOpenAnvilCardPane() {
	return useContext(AnvilCardPaneContext);
}
