import { isUnfinishedRun, type RunStatus } from "@anvil/core";
import { isNotFound } from "../../hooks/useLoadState";

/** Follows a run until it ends, also after a failed request. */
export function activeRunPoll(intervalMs: number) {
	return ({
		state: { data, error },
	}: {
		state: { data?: { status: RunStatus } | null; error: unknown };
	}) => {
		if (error) return isNotFound(error) ? false : intervalMs;
		return isUnfinishedRun(data?.status) ? intervalMs : false;
	};
}
