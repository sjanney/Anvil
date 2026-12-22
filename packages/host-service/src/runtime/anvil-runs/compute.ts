import { statfs } from "node:fs/promises";
import { arch, cpus, platform, totalmem } from "node:os";
import type { TrainingCompute } from "@anvil/core";
import { type GpuReadings, probe } from "./gpu-readings";

export async function pythonVersion(interpreter: string) {
	const output = await probe(interpreter, ["--version"]);
	return output?.startsWith("Python 3.") ? output : null;
}

export async function readTrainingCompute(
	outputRoot: string,
	interpreter: string,
	readings: Promise<GpuReadings>,
): Promise<TrainingCompute> {
	const [python, { gpus, apple }, disk] = await Promise.all([
		pythonVersion(interpreter),
		readings,
		statfs(outputRoot).catch(() => null),
	]);
	const cores = cpus();
	const chip = cores[0]?.model.trim();
	return {
		python,
		processor: chip ? { name: chip, cores: cores.length } : null,
		appleGpu:
			chip && platform() === "darwin" && arch() === "arm64"
				? { name: chip, ...apple }
				: null,
		memoryBytes: totalmem(),
		gpus,
		freeDiskBytes: disk ? disk.bavail * disk.bsize : null,
	};
}
