import { useLingui } from "@lingui/react/macro";
import type { TeamTask } from "../../types";

/** What a task does now, or why it does nothing. */
export function useTaskStatusLabel() {
	const { t } = useLingui();
	return ({
		status,
		waitReason,
		workerState,
	}: Pick<TeamTask, "status" | "waitReason" | "workerState">) => {
		switch (status) {
			case "waiting":
				if (waitReason === "disk_low") return t`Not enough disk space`;
				if (waitReason === "worker_limit") return t`Waits for a free worker`;
				if (waitReason === "dependencies") return t`Waits for other tasks`;
				return t({ message: "Not started", context: "team task" });
			case "starting":
				return t({ message: "Starting", context: "team task" });
			case "running":
				if (workerState === "needs_input") return t`Needs your permission`;
				if (workerState === "idle")
					return t({ message: "Idle", context: "team task" });
				return t({ message: "Working", context: "team task" });
			case "blocked":
				return t({ message: "Blocked", context: "team task" });
			case "done":
				return t({ message: "Done", context: "team task" });
			case "failed":
				return t({ message: "Failed", context: "team task" });
			case "canceled":
				return t({ message: "Stopped", context: "team task" });
		}
	};
}
