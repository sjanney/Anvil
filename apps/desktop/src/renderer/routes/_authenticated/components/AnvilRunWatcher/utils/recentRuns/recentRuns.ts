import type { RunStatus } from "@anvil/core";
import { isUnfinishedRun } from "@anvil/core";

const NEW_RUNS = 20;

/**
 * Asks only for the newest runs, back to the oldest one that has not ended.
 * `known` is the last look, with the newest run first.
 */
export async function recentRuns<T extends { id: string }>(
	list: (limit: number) => Promise<T[]>,
	known: ReadonlyMap<string, RunStatus>,
	maxRuns: number,
): Promise<T[]> {
	const oldestActive = [...known.values()].findLastIndex(isUnfinishedRun);
	const limit = Math.min(oldestActive + 1 + NEW_RUNS, maxRuns);
	const runs = await list(limit);
	const oldest = runs.at(-1);
	// Without a known run at the end, there can be more new runs than it asked for.
	const isComplete = runs.length < limit || (oldest && known.has(oldest.id));
	return isComplete || limit === maxRuns ? runs : list(maxRuns);
}
