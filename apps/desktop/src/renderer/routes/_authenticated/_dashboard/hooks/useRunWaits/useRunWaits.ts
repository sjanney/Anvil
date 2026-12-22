import { useTrainingCompute } from "../useTrainingCompute";

export interface RunWait {
	reason: "disk" | "gpu" | "run";
	neededBytes: number | null;
	freeBytes: number | null;
}

/** Why each queued run on this machine has not started yet, by run id. */
export function useRunWaits(
	hasQueuedRuns: boolean,
): ReadonlyMap<string, RunWait> {
	const { data } = useTrainingCompute({ enabled: hasQueuedRuns, live: true });
	return new Map(
		(hasQueuedRuns ? (data?.queue.waiting ?? []) : []).map(
			({ id, reason, neededBytes }) => [
				id,
				{ reason, neededBytes, freeBytes: data?.freeDiskBytes ?? null },
			],
		),
	);
}
