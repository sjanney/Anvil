import { spawn } from "node:child_process";

const KEEP_BYTES = 1024 * 1024;
const GRACE_MS = 5000;

export interface CommandResult {
	exitCode: number | null;
	seconds: number;
	/** The end of what the command printed, both streams together. */
	output: string;
	timedOut: boolean;
	stopped: boolean;
}

/**
 * Runs a shell command in its own process group. A timeout or a stop ends the
 * whole group, and anything still left in it when the command exits.
 */
export function runCommand(
	command: string,
	{
		cwd,
		env,
		timeoutMs,
		signal,
		graceMs = GRACE_MS,
	}: {
		cwd: string;
		env: NodeJS.ProcessEnv;
		timeoutMs: number;
		signal?: AbortSignal;
		graceMs?: number;
	},
): Promise<CommandResult> {
	const started = performance.now();
	const child = spawn("/bin/sh", ["-c", command], {
		cwd,
		env,
		detached: true,
		stdio: ["ignore", "pipe", "pipe"],
	});
	let output = "";
	const keep = (chunk: Buffer) => {
		output = (output + chunk.toString("utf8")).slice(-KEEP_BYTES);
	};
	child.stdout?.on("data", keep);
	child.stderr?.on("data", keep);
	let timedOut = false;
	let stopped = false;
	const killGroup = (name: NodeJS.Signals) => {
		try {
			if (child.pid) process.kill(-child.pid, name);
		} catch {
			// The group is already gone.
		}
	};
	let forceTimer: ReturnType<typeof setTimeout> | undefined;
	const end = () => {
		killGroup("SIGTERM");
		forceTimer ??= setTimeout(() => killGroup("SIGKILL"), graceMs);
	};
	const timer = setTimeout(() => {
		timedOut = true;
		end();
	}, timeoutMs);
	const onAbort = () => {
		stopped = true;
		end();
	};
	if (signal?.aborted) onAbort();
	signal?.addEventListener("abort", onAbort, { once: true });
	return new Promise((resolve) => {
		const finish = (exitCode: number | null) => {
			clearTimeout(timer);
			clearTimeout(forceTimer);
			signal?.removeEventListener("abort", onAbort);
			killGroup("SIGKILL");
			resolve({
				exitCode,
				seconds: (performance.now() - started) / 1000,
				output,
				timedOut,
				stopped,
			});
		};
		child.on("error", (error) => {
			output += `\n${error.message}`;
			finish(null);
		});
		child.on("close", (code) => finish(code));
	});
}
