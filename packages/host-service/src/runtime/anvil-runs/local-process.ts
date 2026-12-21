import { spawn } from "node:child_process";
import type { RunConfiguration, RunSpec } from "@anvil/core";
import { stripTerminalRuntimeEnv } from "../../terminal/env-strip";

// The pipe closes even if the host crashes. Keep it out of the trainer's fd table.
const supervise = `
const { spawn } = require("node:child_process");
const [command, ...args] = JSON.parse(process.argv[1]);
const { ELECTRON_RUN_AS_NODE, ...env } = process.env;
const child = spawn(command, args, { env, detached: true, stdio: ["ignore", "inherit", "inherit"] });
let timer;
function signalGroup(signal) {
  if (!child.pid) return;
  try { process.kill(-child.pid, signal); }
  catch (error) { if (error.code !== "ESRCH") console.error(error.message); }
}
function stop() {
  if (timer) return;
  signalGroup("SIGTERM");
  timer = setTimeout(() => signalGroup("SIGKILL"), 2000);
}
process.stdin.on("end", stop).resume();
process.on("SIGTERM", stop);
child.on("error", (error) => console.error(error.message));
child.on("close", (code) => {
  clearTimeout(timer);
  signalGroup("SIGKILL");
  process.stdin.destroy();
  process.exitCode = code ?? 1;
});
`;

export function startRunProcess(
	spec: RunSpec,
	cwd: string,
	outputDir: string,
	configuration: RunConfiguration | null = null,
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
				...shellEnv,
				ELECTRON_RUN_AS_NODE: "1",
				ANVIL_RUN_DIR: outputDir,
				ANVIL_MODEL: configuration?.model ?? "",
				ANVIL_DATASET: configuration?.dataset ?? "",
				CUDA_VISIBLE_DEVICES: spec.gpuIds.join(","),
			},
			stdio: ["pipe", "pipe", "pipe"],
		},
	);
}
