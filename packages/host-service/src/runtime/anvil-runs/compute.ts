import { execFile } from "node:child_process";
import { statfs } from "node:fs/promises";
import { arch, cpus, platform, totalmem } from "node:os";
import { promisify } from "node:util";
import type { TrainingCompute } from "@anvil/core";

const execute = promisify(execFile);

async function probe(command: string, args: string[]) {
	return execute(command, args, { timeout: 2500, maxBuffer: 64 * 1024 })
		.then(({ stdout }) => stdout.trim())
		.catch(() => null);
}

function numberOrNull(value: string | undefined) {
	if (!value || !/^\d+$/.test(value)) return null;
	const result = Number(value);
	return Number.isSafeInteger(result) ? result : null;
}

export async function pythonVersion(interpreter: string) {
	const output = await probe(interpreter, ["--version"]);
	return output?.startsWith("Python 3.") ? output : null;
}

export async function readTrainingCompute(
	outputRoot: string,
	interpreter = "python3",
): Promise<TrainingCompute> {
	const [python, devices, disk] = await Promise.all([
		pythonVersion(interpreter),
		probe("nvidia-smi", [
			"--query-gpu=index,name,memory.total,memory.used,utilization.gpu",
			"--format=csv,noheader,nounits",
		]),
		statfs(outputRoot).catch(() => null),
	]);
	const gpus: TrainingCompute["gpus"] = [];
	for (const line of devices?.split("\n") ?? []) {
		const [index, name, memory, used, utilization] = line
			.split(",")
			.map((part) => part.trim());
		const id = numberOrNull(index);
		if (id === null || !name) continue;
		gpus.push({
			id,
			name,
			memoryMiB: numberOrNull(memory),
			usedMiB: numberOrNull(used),
			utilization: numberOrNull(utilization),
		});
	}
	const cores = cpus();
	const chip = cores[0]?.model.trim();
	return {
		python,
		processor: chip ? { name: chip, cores: cores.length } : null,
		appleGpu:
			chip && platform() === "darwin" && arch() === "arm64"
				? { name: chip }
				: null,
		memoryBytes: totalmem(),
		gpus,
		freeDiskBytes: disk ? disk.bavail * disk.bsize : null,
	};
}
