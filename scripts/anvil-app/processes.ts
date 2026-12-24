import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const KILL_TIMEOUT_MS = 10_000;

/** Every process of the Anvil with this data folder, also one that left its process group. */
export function processesWithData(dataDir: string) {
	const args = process.platform === "darwin" ? ["-axEww"] : ["axeww"];
	const { stdout } = spawnSync("ps", [...args, "-o", "pid=,command="], {
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	});
	return stdout
		.split("\n")
		.filter((line) => line.includes(`ANVIL_LOCAL_DATA_DIR=${dataDir}`))
		.map((line) => ({
			pid: Number.parseInt(line, 10),
			command: line
				.trim()
				.replace(/^\d+\s+/, "")
				.slice(0, 400),
		}))
		.filter(({ pid }) => pid !== process.pid);
}

export function hostIsRunning(dataDir: string) {
	const root = join(dataDir, "desktop", "host");
	if (!existsSync(root)) return false;
	return readdirSync(root).some((id) => {
		const file = join(root, id, "manifest.json");
		if (!existsSync(file)) return false;
		try {
			process.kill(JSON.parse(readFileSync(file, "utf8")).pid, 0);
			return true;
		} catch {
			return false;
		}
	});
}

/** Returns the processes that are still there after ten seconds. */
export async function killProcessesWithData(
	dataDir: string,
	eachTime: () => void = () => {},
) {
	const deadline = Date.now() + KILL_TIMEOUT_MS;
	// A supervisor can start a process again while the others end.
	for (;;) {
		eachTime();
		const left = processesWithData(dataDir).map(({ pid }) => pid);
		if (left.length === 0 || Date.now() > deadline) return left;
		for (const pid of left) {
			try {
				process.kill(pid, "SIGKILL");
			} catch {}
		}
		await Bun.sleep(200);
	}
}
