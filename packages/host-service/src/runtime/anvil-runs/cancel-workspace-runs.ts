import type { HostDb } from "../../db";
import { STOP_GRACE_MS } from "./local-process";
import { findWorkspaceRuns } from "./workspace-runs";

const POLL_MS = 100;

/**
 * Cancels the runs of a workspace and waits until they let go of its files.
 * Returns how many it canceled.
 */
export async function cancelWorkspaceRuns(
	db: HostDb,
	runs: { cancel(id: string): unknown },
	workspaceId: string,
	{ timeoutMs = STOP_GRACE_MS + 5000, pollMs = POLL_MS } = {},
): Promise<number> {
	const found = findWorkspaceRuns(db, [workspaceId]);
	// Queued runs first, or the next one starts when the running one stops.
	for (const { id } of [...found].reverse()) runs.cancel(id);
	const deadline = Date.now() + timeoutMs;
	while (
		findWorkspaceRuns(db, [workspaceId]).length > 0 &&
		Date.now() < deadline
	)
		await new Promise((resolve) => setTimeout(resolve, pollMs));
	return found.length;
}
