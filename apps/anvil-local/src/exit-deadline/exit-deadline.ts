const CLOSE_DEADLINE_MS = 5000;

/**
 * Ends the process when it is still closing some time after the app did. A
 * backend that stays keeps the data folder, and Anvil cannot open again. The
 * database recovers from a hard exit at its next start.
 */
export async function exitWhenCloseHangs(
	appClosed: Promise<void>,
	exit: (code: number) => void,
	deadlineMs = CLOSE_DEADLINE_MS,
): Promise<void> {
	await appClosed;
	setTimeout(() => {
		console.error("[anvil-local] did not close in time");
		exit(1);
	}, deadlineMs).unref();
}
