import type { RunStatus, RunStopReason } from "@anvil/core";

interface FailureCandidate {
	projectId: string;
	status: RunStatus;
	createdAt: number;
	finishedAt: number | null;
	stopReason?: RunStopReason | null;
}

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** The newest unplanned failure of each project from the last week, if nobody launched a run there after it failed. */
export function unresolvedFailures<T extends FailureCandidate>(
	runs: readonly T[],
	now: number,
): T[] {
	const lastLaunch = new Map<string, number>();
	const newestFailure = new Map<string, T>();
	for (const run of runs) {
		lastLaunch.set(
			run.projectId,
			Math.max(run.createdAt, lastLaunch.get(run.projectId) ?? 0),
		);
		const known = newestFailure.get(run.projectId);
		if (
			run.status === "failed" &&
			run.stopReason !== "budget" &&
			(!known || failedAt(run) > failedAt(known))
		)
			newestFailure.set(run.projectId, run);
	}
	return [...newestFailure.values()].filter(
		(run) =>
			now - failedAt(run) < MAX_AGE_MS &&
			(lastLaunch.get(run.projectId) ?? 0) <= failedAt(run),
	);
}

function failedAt({ createdAt, finishedAt }: FailureCandidate): number {
	return finishedAt ?? createdAt;
}
