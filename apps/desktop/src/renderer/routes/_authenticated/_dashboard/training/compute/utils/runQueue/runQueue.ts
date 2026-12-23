import { wantsGpu } from "@anvil/core";
import type { RunWait } from "../../../../hooks/useRunWaits";
import { isLocalRun, placeKey } from "../../../../utils/runPlace";
import type { TrainingRunRow } from "../../../types";
import { isBusy } from "../processors";

export interface QueuedRun {
	run: TrainingRunRow;
	wait: RunWait | undefined;
	/** The name of the run that has to end first, when that is certain. */
	waitingFor?: string;
	/** How long the same command took before. */
	expectedMs: number | null;
}

const commandKey = ({ projectId, spec, place }: TrainingRunRow) =>
	JSON.stringify([projectId, spec.command, spec.args, placeKey(place)]);

function expectedMs(run: TrainingRunRow, runs: readonly TrainingRunRow[]) {
	const key = commandKey(run);
	const times = runs
		.filter(
			(other) => other.status === "succeeded" && commandKey(other) === key,
		)
		.flatMap(({ startedAt, finishedAt }) =>
			startedAt && finishedAt ? [finishedAt - startedAt] : [],
		)
		.sort((a, b) => a - b);
	return times[Math.floor(times.length / 2)] ?? null;
}

/** The queued runs in the order that they start, and what each one waits for. */
export function runQueue(
	runs: readonly TrainingRunRow[],
	waits: ReadonlyMap<string, RunWait>,
): QueuedRun[] {
	const queued = runs
		.filter(({ status }) => status === "queued")
		.toSorted((a, b) => a.createdAt - b.createdAt);
	return queued.map((run, index) => {
		const wait = waits.get(run.id);
		const usesGpu = wantsGpu(run.spec);
		// Anvil knows the order of the queue on this machine only.
		const sharesQueue = (other: TrainingRunRow) =>
			isLocalRun(run) && isLocalRun(other) && wantsGpu(other.spec) === usesGpu;
		const previous = queued
			.slice(0, index)
			.findLast(
				(other) => sharesQueue(other) && waits.get(other.id)?.reason !== "disk",
			);
		const active = runs.find(
			(other) =>
				isBusy(other) &&
				sharesQueue(other) &&
				(!usesGpu ||
					run.spec.gpuIds.some((id) =>
						(other.assignedGpuIds?.length
							? other.assignedGpuIds
							: other.spec.gpuIds
						).includes(id),
					)),
		);
		return {
			run,
			wait,
			waitingFor: (previous ?? active)?.spec.name,
			expectedMs: expectedMs(run, runs),
		};
	});
}
