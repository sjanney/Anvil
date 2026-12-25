import { type ChildProcess, spawn } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { createInterface } from "node:readline";
import type { Readable } from "node:stream";
import {
	type AnvilLocalSession,
	anvilLocalSessionSchema,
} from "main/lib/anvil-local-session";
import { z } from "zod";

const MAX_RESTARTS = 5;
const RESTART_DELAY_MS = 1000;
const STABLE_AFTER_MS = 60_000;
// Longer than the backend gives itself to close.
const KILL_AFTER_MS = 8000;

const reportSchema = z.discriminatedUnion("type", [
	z.object({ type: z.literal("ready"), session: anvilLocalSessionSchema }),
	z.object({
		type: z.literal("failed"),
		reason: z.enum(["in-use", "port-busy", "error"]),
	}),
]);

export type AnvilBackendFailure = "in-use" | "port-busy" | "error";

export class AnvilBackendError extends Error {
	constructor(readonly reason: AnvilBackendFailure) {
		super(`The Anvil backend did not start: ${reason}`);
	}
}

export interface AnvilBackendOptions {
	binary: string;
	args?: string[];
	dataDir: string;
	port: number;
	logFile: string;
	restartDelayMs?: number;
	/** Called when it stops too often. Resolve true to start it again. */
	onGaveUp?: (reason: AnvilBackendFailure) => Promise<boolean>;
}

/**
 * Starts the backend and keeps it running. It exits by itself when this
 * process ends, because that closes its stdin.
 */
export async function startAnvilBackend(
	options: AnvilBackendOptions,
): Promise<{ session: AnvilLocalSession; stop: () => Promise<void> }> {
	let stopped = false;
	let restarts = 0;
	let current: ChildProcess | undefined;
	const start = () =>
		launch(options, (child) => {
			current = child;
		});

	const keepRunning = (child: ChildProcess) => {
		const startedAt = Date.now();
		const onExit = () => {
			if (stopped) return;
			const { exitCode: code, signalCode: signal } = child;
			console.error("[anvil-backend] Stopped:", { code, signal });
			if (Date.now() - startedAt > STABLE_AFTER_MS) restarts = 0;
			restart("error");
		};
		// It can end between its report and this call.
		if (hasEnded(child)) onExit();
		else child.once("exit", onExit);
	};
	const restart = (reason: AnvilBackendFailure) => {
		if (restarts >= MAX_RESTARTS) {
			console.error("[anvil-backend] Stopped too often; not restarting");
			void options.onGaveUp?.(reason).then((isWanted) => {
				if (!isWanted || stopped) return;
				restarts = 0;
				restart(reason);
			});
			return;
		}
		restarts += 1;
		setTimeout(() => {
			if (stopped) return;
			start().then(
				({ child }) => (stopped ? child.kill() : keepRunning(child)),
				(error) => {
					console.error("[anvil-backend] Restart failed:", error);
					if (stopped) return;
					restart(error instanceof AnvilBackendError ? error.reason : "error");
				},
			);
		}, options.restartDelayMs ?? RESTART_DELAY_MS);
	};

	const { child, session } = await start();
	keepRunning(child);
	return {
		session,
		stop: async () => {
			stopped = true;
			if (current) await stopChild(current);
		},
	};
}

const hasEnded = (child: ChildProcess) =>
	child.exitCode !== null || child.signalCode !== null;

/** Resolves when the process is gone, so that its data folder and port are free. */
function stopChild(child: ChildProcess): Promise<void> {
	return new Promise((resolve) => {
		if (hasEnded(child)) return resolve();
		const kill = setTimeout(() => child.kill("SIGKILL"), KILL_AFTER_MS);
		child.once("exit", () => {
			clearTimeout(kill);
			resolve();
		});
		child.kill();
	});
}

function launch(
	options: AnvilBackendOptions,
	onSpawn: (child: ChildProcess) => void,
): Promise<{ child: ChildProcess; session: AnvilLocalSession }> {
	return new Promise((resolve, reject) => {
		const log = openSync(options.logFile, "a", 0o600);
		const child = spawn(options.binary, options.args ?? [], {
			env: {
				HOME: process.env.HOME,
				PATH: process.env.PATH,
				TMPDIR: process.env.TMPDIR,
				USER: process.env.USER,
				ANVIL_LOCAL_DATA_DIR: options.dataDir,
				ANVIL_LOCAL_PORT: String(options.port),
			},
			stdio: ["pipe", log, log, "pipe"],
		});
		closeSync(log);
		onSpawn(child);
		child.stdin?.on("error", () => {});
		const fail = (reason: AnvilBackendFailure) => {
			child.kill();
			reject(new AnvilBackendError(reason));
		};
		child.once("error", () => fail("error"));
		const lines = createInterface({ input: child.stdio[3] as Readable });
		// The pipe closes after its last line, so a report is never lost to an exit.
		const onClose = () => fail("error");
		lines.once("close", onClose);
		lines.once("line", (line) => {
			lines.off("close", onClose);
			try {
				const report = reportSchema.parse(JSON.parse(line));
				if (report.type === "failed") fail(report.reason);
				else resolve({ child, session: report.session });
			} catch {
				fail("error");
			}
		});
	});
}
