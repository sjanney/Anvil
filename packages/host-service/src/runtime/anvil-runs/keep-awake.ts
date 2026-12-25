import { spawn } from "node:child_process";

/** Time for an agent to read the result of a run and start the next one. */
const LINGER_MS = 10 * 60_000;

/**
 * Stops a Mac from going to sleep by itself. `-w` ends it with this process, so a
 * crash leaves nothing behind. The screen can turn off, and a closed lid still sleeps.
 */
function blockSleep() {
	if (process.platform !== "darwin") return () => {};
	const child = spawn(
		"/usr/bin/caffeinate",
		["-i", "-w", String(process.pid)],
		{ stdio: "ignore" },
	);
	child.on("error", (error) =>
		console.warn("[anvil-runs] could not keep the Mac awake:", error),
	);
	child.unref();
	return () => {
		child.kill();
	};
}

/** Keeps the computer awake while runs need it, and for a short time after. */
export class KeepAwake {
	private release: (() => void) | undefined;
	private timer: NodeJS.Timeout | undefined;

	constructor(
		private readonly block: () => () => void = blockSleep,
		private readonly lingerMs = LINGER_MS,
	) {}

	set(isNeeded: boolean) {
		if (isNeeded) {
			clearTimeout(this.timer);
			this.timer = undefined;
			this.release ??= this.block();
		} else if (this.release && !this.timer) {
			this.timer = setTimeout(() => this.stop(), this.lingerMs);
			this.timer.unref();
		}
	}

	stop() {
		clearTimeout(this.timer);
		this.timer = undefined;
		this.release?.();
		this.release = undefined;
	}
}
