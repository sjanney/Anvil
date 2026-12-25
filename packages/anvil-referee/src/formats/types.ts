export type Direction = "min" | "max";

export type LoggedStatus = "keep" | "discard" | "crash";

export interface LoggedRun {
	/** As the log wrote it. It is checked before git sees it. */
	commit: string;
	/** Null for a crash: a crash is not a result. */
	value: number | null;
	status: LoggedStatus;
	description: string;
	seconds: number | null;
}

export interface LoopLog {
	format: string;
	metric: string;
	/** Null when the log does not say. */
	direction: Direction | null;
	runs: LoggedRun[];
	/** What the loop ran, when the format fixes it. Never read from the log. */
	command: string | null;
	/** Files that the command needs and that git does not keep, copied from the checkout. */
	copies: string[];
}

export interface LogFormat {
	name: string;
	/** True when the text is in this format. */
	detect: (text: string, fileName: string) => boolean;
	parse: (text: string) => LoopLog;
}

export class LogError extends Error {}
