interface SavedCheckpoint {
	runId: string;
	runName: string;
	sizeBytes: number | null;
}

/** One entry for each run, in the order of its first checkpoint. */
export function checkpointsByRun(saved: readonly SavedCheckpoint[]) {
	const runs = new Map<
		string,
		SavedCheckpoint & { count: number; sizeBytes: number }
	>();
	for (const { runId, runName, sizeBytes } of saved) {
		const known = runs.get(runId);
		runs.set(runId, {
			runId,
			runName,
			count: (known?.count ?? 0) + 1,
			sizeBytes: (known?.sizeBytes ?? 0) + (sizeBytes ?? 0),
		});
	}
	return [...runs.values()];
}
