import type { ReactNode } from "react";
import type { CatalogSection } from "../../../components/CatalogList";

export const MODEL_TABS = ["models", "datasets", "downloaded"] as const;
export type ModelTab = (typeof MODEL_TABS)[number];

/** What one tab shows in the list pane. */
export interface TabList {
	sections: CatalogSection[];
	isLoading: boolean;
	isStale?: boolean;
	error?: unknown;
	onRetry?: () => void;
	/** The search and the filters above the rows. */
	controls: ReactNode;
	footer?: ReactNode;
}
