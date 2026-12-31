import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const pidFile = (outputRoot: string) => join(outputRoot, "supervisor.pid");

/** Saves the processes of the active runs, so that the next host can wait for them. */
export function saveSupervisors(outputRoot: string, pids: number[]) {
	try {
		writeFileSync(pidFile(outputRoot), pids.join("\n"));
	} catch (error) {
		console.warn("[anvil-runs] could not save the supervisor pid:", error);
	}
}

/** The processes of an earlier host that have not ended. */
export function previousSupervisors(outputRoot: string) {
	try {
		return readFileSync(pidFile(outputRoot), "utf8")
			.split("\n")
			.map(Number)
			.filter((pid) => pid > 1 && isAlive(pid));
	} catch {
		return [];
	}
}

export function isAlive(pid: number) {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
}
