import { spawn } from "node:child_process";
import type { RunConfiguration, RunSpec } from "@anvil/core";
import { stripTerminalRuntimeEnv } from "../../terminal/env-strip";

export const STOP_GRACE_MS = 30_000;
/** Its time is when the training process ended. */
export const ENDED_FILE = ".ended";

// The pipe closes even if the host crashes. Keep it out of the trainer's fd table.
// Do not use process.stdout or console here: Node makes the shared pipe non-blocking.
const supervise = `
const { spawn } = require("node:child_process");
const { writeFileSync, writeSync } = require("node:fs");
const { signals } = require("node:os").constants;
const [command, ...args] = JSON.parse(process.argv[1]);
const { ELECTRON_RUN_AS_NODE, ...env } = process.env;
for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(signal, stop);
let timer;
const child = spawn(command, args, { env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
// A script that prints after the host is gone would fail on the closed pipe before it saves.
const relay = (fd) => (chunk) => { try { writeSync(fd, chunk); } catch {} };
child.stdout.on("data", relay(1));
child.stderr.on("data", relay(2));
function report(message) {
  relay(2)(message + "\\n");
}
function signalGroup(signal) {
  if (!child.pid) return;
  try { process.kill(-child.pid, signal); }
  catch (error) { if (error.code !== "ESRCH") report(error.message); }
}
function stop() {
  if (timer) return;
  signalGroup("SIGTERM");
  timer = setTimeout(() => signalGroup("SIGKILL"), ${STOP_GRACE_MS});
}
process.stdin.on("end", stop).resume();
child.on("error", (error) => report(error.message));
child.on("close", (code, signal) => {
  // ANVIL: a later host reads when the script stopped writing, even if this host was gone.
  try { writeFileSync(env.ANVIL_RUN_DIR + "/${ENDED_FILE}", ""); } catch {}
  if (signal && !timer) report("The training process was stopped by " + signal + "." + (signal === "SIGKILL" ? " The system may be out of memory." : ""));
  clearTimeout(timer);
  signalGroup("SIGKILL");
  process.stdin.destroy();
  process.exitCode = code ?? 128 + (signals[signal] ?? 0);
});
`;

export function startRunProcess(
	spec: RunSpec,
	cwd: string,
	outputDir: string,
	configuration: RunConfiguration | null = null,
	anvilEnv: Record<string, string> = {},
) {
	const shellEnv = stripTerminalRuntimeEnv(
		Object.fromEntries(
			Object.entries(process.env).filter(
				(entry): entry is [string, string] => entry[1] !== undefined,
			),
		),
	);
	return spawn(
		process.execPath,
		["-e", supervise, JSON.stringify([spec.command, ...spec.args])],
		{
			cwd,
			env: {
				PYTHONUNBUFFERED: "1",
				...shellEnv,
				ELECTRON_RUN_AS_NODE: "1",
				...(spec.seed !== undefined && {
					ANVIL_SEED: String(spec.seed),
					PYTHONHASHSEED: String(spec.seed),
				}),
				ANVIL_PROJECT_DIR: cwd,
				ANVIL_RESUME_FROM: "",
				CUDA_VISIBLE_DEVICES: "",
				...anvilEnv,
				ANVIL_RUN_DIR: outputDir,
				ANVIL_MODEL: configuration?.model ?? "",
				ANVIL_DATASET: configuration?.dataset ?? "",
			},
			stdio: ["pipe", "pipe", "pipe"],
		},
	);
}
