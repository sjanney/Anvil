import type { RunSpec, RunStatus } from "@anvil/core";

export interface WatchedRun {
	id: string;
	spec: Pick<RunSpec, "name">;
	status: RunStatus;
	createdAt: number;
	metrics?: Record<string, number> | null;
}

const ACTIVE: ReadonlySet<RunStatus> = new Set([
	"queued",
	"running",
	"canceling",
]);
const ANNOUNCED: ReadonlySet<RunStatus> = new Set([
	"succeeded",
	"failed",
	"interrupted",
]);

export const isActiveStatus = (status: RunStatus) => ACTIVE.has(status);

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
			: ACTIVE.has(before);
	});
}
