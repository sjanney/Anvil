import type { TeamTask } from "../../types";

type Task = Pick<
	TeamTask,
	"key" | "status" | "dependsOn" | "workerState" | "waitReason"
>;

/** The tasks of an active team that do not go on until a person acts. */
export function tasksThatNeedYou<T extends Task>(tasks: readonly T[]): T[] {
	// All tasks of a team wait for the same disk, so one stands for them.
	const waitsForDisk = tasks.find(
		({ waitReason }) => waitReason === "disk_low",
	);
	const holdsUpOthers = (key: string) =>
		tasks.some(
			({ status, dependsOn }) =>
				status === "waiting" && dependsOn.includes(key),
		);
	return tasks.filter(
		(task) =>
			task.status === "blocked" ||
			task.status === "failed" ||
			(task.status === "running" && task.workerState === "needs_input") ||
			(task.status === "canceled" && holdsUpOthers(task.key)) ||
			task === waitsForDisk,
	);
}
