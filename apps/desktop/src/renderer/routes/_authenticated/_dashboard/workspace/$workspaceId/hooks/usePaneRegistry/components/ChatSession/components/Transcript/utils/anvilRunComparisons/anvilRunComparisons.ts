import type { TurnGroup } from "@superset/chat/core";

/** For each turn that shows two or more run cards, its last card and the runs to compare under it. */
export function anvilRunComparisons(
	groups: readonly TurnGroup[],
	owners: ReadonlyMap<string, string>,
): ReadonlyMap<string, readonly string[]> {
	const runOfItem = new Map(
		[...owners].map(([runId, itemId]) => [itemId, runId]),
	);
	const comparisons = new Map<string, readonly string[]>();
	for (const group of groups) {
		const shown = group.entries.flatMap((entry) =>
			(entry.kind === "tool_run" ? entry.items : [entry.item]).filter(
				({ id }) => runOfItem.has(id),
			),
		);
		const last = shown.at(-1);
		if (shown.length < 2 || !last) continue;
		comparisons.set(
			last.id,
			shown.flatMap(({ id }) => runOfItem.get(id) ?? []),
		);
	}
	return comparisons;
}
