import type { RunLog } from "./run-store";

const LOG_TAIL_CHARS = 64 * 1024;

/** Adds text to the end of a log, and drops the start of a long one. */
export function appendLog(log: RunLog, text: string) {
	log.logTail += text;
	if (log.logTail.length <= LOG_TAIL_CHARS) return;
	log.logTail = log.logTail.slice(-LOG_TAIL_CHARS);
	log.logTruncated = true;
}
