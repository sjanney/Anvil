import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { cpus, release, type as systemType, totalmem } from "node:os";
import { promisify } from "node:util";
import type { RunMachine } from "@anvil/core";

const GIB = 1024 ** 3;
const execute = promisify(execFile);

const defaults = {
	platform: process.platform as NodeJS.Platform,
	run: async (command: string, args: string[]) =>
		(await execute(command, args, { timeout: 4000 })).stdout,
	readText: (path: string) => readFile(path, "utf8"),
	processor: () => cpus()[0]?.model.trim() || null,
	cores: () => cpus().length,
	memoryBytes: totalmem,
};

/** What a speed depends on besides the code. Holds nothing that names the computer or its user. */
export async function readMachine(
	overrides: Partial<typeof defaults> = {},
): Promise<RunMachine> {
	const { platform, run, readText, processor, cores, memoryBytes } = {
		...defaults,
		...overrides,
	};
	const system =
		platform === "darwin"
			? run("sw_vers", ["-productVersion"]).then(
					(version) => `macOS ${version.trim()}`,
				)
			: readText("/etc/os-release").then(
					(text) => text.match(/^PRETTY_NAME="?([^"\n]+)/m)?.[1] ?? null,
				);
	const driver =
		platform === "linux"
			? run("nvidia-smi", [
					"--query-gpu=driver_version",
					"--format=csv,noheader",
				]).then((text) => text.match(/^[\d.]+$/m)?.[0] ?? null)
			: null;
	const [systemName, gpuDriver] = await Promise.all([
		system.catch(() => null),
		driver?.catch(() => null) ?? null,
	]);
	return {
		system: systemName ?? `${systemType()} ${release()}`,
		processor: processor(),
		cores: cores(),
		memoryGiB: Math.round(memoryBytes() / GIB),
		gpuDriver,
	};
}
