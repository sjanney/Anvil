import type { startRunProcess } from "./local-process";

/**
 * A run on any machine, as the queue sees it. Ending stdin asks it to stop,
 * and `close` reports the exit code of the training process.
 */
export type RunProcess = Pick<
	ReturnType<typeof startRunProcess>,
	"stdin" | "stdout" | "stderr"
> & {
	pid?: number;
	on(event: "error", listener: (error: Error) => void): void;
	once(event: "exit" | "close", listener: (code: number | null) => void): void;
};

/** A run on another machine. It goes on when this host lets go of it. */
export type RemoteRunProcess = RunProcess & {
	/** False while the training has not started or does not answer. */
	readonly live: boolean;
	detach(): void;
	/** Stops waiting for a machine that does not answer. */
	abandon(): void;
};
