import type { RendererContext } from "@superset/panes";
import { useCallback } from "react";
import {
	ANVIL_CARD_PANE_KIND,
	type PaneViewerData,
} from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { OpenAnvilCard } from "../../../ChatSession/providers/AnvilCardPaneProvider";

/** One pane for each card: opening the same one again focuses its pane. */
export function useOpenAnvilCard(
	store: RendererContext<PaneViewerData>["store"],
): OpenAnvilCard {
	return useCallback(
		(data) =>
			store.getState().openPane({ pane: { kind: ANVIL_CARD_PANE_KIND, data } }),
		[store],
	);
}
