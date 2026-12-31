import type { RunHandlers } from "./handler";
import { changeRun } from "./records";

export const checkpointHandlers: RunHandlers = {
	checkpoints: (_, { demo }) =>
		demo.runs.flatMap((run) =>
			(run.progress?.checkpoints ?? [])
				.filter(({ format }) => format !== null)
				.map((checkpoint) => ({
					...checkpoint,
					runId: run.id,
					runName: run.spec.name,
					projectId: run.projectId,
				})),
		),
	keepCheckpoint: () => null,
	removeCheckpoint: ({ id, name }, host) => {
		changeRun(host, id, (run) => ({
			...run,
			progress: run.progress && {
				...run.progress,
				checkpoints: run.progress.checkpoints.filter(
					(checkpoint) => checkpoint.name !== name,
				),
			},
			artifacts: {
				...run.artifacts,
				checkpoints: run.artifacts.checkpoints.filter(
					(checkpoint) => checkpoint !== name,
				),
			},
		}));
		return null;
	},
	oldCheckpoints: () => ({ runs: 3, checkpoints: 9, bytes: 396e6 }),
	removeOldCheckpoints: () => ({ runs: 0, checkpoints: 0, bytes: 0 }),
};
