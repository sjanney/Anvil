import { isUnfinishedRun, type RunSpec, type RunStatus } from "@anvil/core";

export interface WatchedRun {
	id: string;
	spec: Pick<RunSpec, "name">;
	status: RunStatus;
	createdAt: number;
	metrics?: Record<string, number> | null;
}

const ANNOUNCED: ReadonlySet<RunStatus> = new Set([
	"succeeded",
	"failed",
	"interrupted",
]);

/** The runs that ended since the last look, also those that started and ended between two looks. */
export function runEvents(
	previous: ReadonlyMap<string, RunStatus>,
	runs: readonly WatchedRun[],
	watchingSince: number,
): WatchedRun[] {
	return runs.filter((run) => {
		if (!ANNOUNCED.has(run.status)) return false;
		const before = previous.get(run.id);
		return before === undefined
			? run.createdAt >= watchingSince
			: isUnfinishedRun(before);
	});
}
