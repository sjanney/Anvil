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
}

/**
 * Starts the backend and keeps it running. It exits by itself when this
 * process ends, because that closes its stdin.
 */
export async function startAnvilBackend(
	options: AnvilBackendOptions,
): Promise<{ session: AnvilLocalSession; stop: () => void }> {
	let stopped = false;
	let restarts = 0;
	let current: ChildProcess;

	const keepRunning = (child: ChildProcess) => {
		current = child;
		const startedAt = Date.now();
		child.once("exit", (code, signal) => {
			if (stopped) return;
			console.error("[anvil-backend] Stopped:", { code, signal });
			if (Date.now() - startedAt > STABLE_AFTER_MS) restarts = 0;
			restart();
		});
	};
	const restart = () => {
		if (restarts >= MAX_RESTARTS) {
			console.error("[anvil-backend] Stopped too often; not restarting");
			return;
		}
		restarts += 1;
		setTimeout(() => {
			if (stopped) return;
			launch(options).then(
				({ child }) => (stopped ? child.kill() : keepRunning(child)),
				(error) => {
					console.error("[anvil-backend] Restart failed:", error);
					if (!stopped) restart();
				},
			);
		}, options.restartDelayMs ?? RESTART_DELAY_MS);
	};

	const { child, session } = await launch(options);
	keepRunning(child);
	return {
		session,
		stop: () => {
			stopped = true;
			current.kill();
		},
	};
}

function launch(
	options: AnvilBackendOptions,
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
		child.stdin?.on("error", () => {});
		const fail = (reason: AnvilBackendFailure) => {
			child.kill();
			reject(new AnvilBackendError(reason));
		};
		child.once("error", () => fail("error"));
		// "close" waits for the report pipe, so a report is never lost to "exit".
		child.once("close", () => fail("error"));
		createInterface({ input: child.stdio[3] as Readable }).once(
			"line",
			(line) => {
				try {
					const report = reportSchema.parse(JSON.parse(line));
					if (report.type === "failed") fail(report.reason);
					else resolve({ child, session: report.session });
				} catch {
					fail("error");
				}
			},
		);
	});
}
