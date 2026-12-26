import type { RunFilter } from "../filterRuns";
import type { RunSort } from "../sortRuns";

/** What the runs list shows, and in which order. */
export interface SavedFilter {
	filter: RunFilter;
	sort: RunSort;
}

const keyOf = ({ filter, sort }: SavedFilter) =>
	JSON.stringify([
		filter.text.trim().toLowerCase(),
		filter.status,
		filter.projectId,
		filter.tag || null,
		sort.by,
		sort.by === "metric" ? sort.key : null,
	]);

export const isSameFilter = (a: SavedFilter, b: SavedFilter) =>
	keyOf(a) === keyOf(b);
