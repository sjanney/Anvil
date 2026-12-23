import { execFile } from "node:child_process";
import { arch, platform } from "node:os";
import { promisify } from "node:util";
import type { TrainingCompute } from "@anvil/core";

const MIB = 1024 ** 2;

export interface GpuReadings {
	gpus: TrainingCompute["gpus"];
	/** What the GPU of an Apple chip does now. */
	apple: { utilization: number | null; usedMiB: number | null } | null;
}

export async function probe(command: string, args: string[]) {
	return promisify(execFile)(command, args, {
		timeout: 2500,
		maxBuffer: 256 * 1024,
	})
		.then(({ stdout }) => stdout.trim())
		.catch(() => null);
}

/** Null for a value that the card does not report, such as "[N/A]". */
function numberOrNull(value: string | undefined) {
	return value && /^\d+(\.\d+)?$/.test(value) ? Number(value) : null;
}

export const NVIDIA_FIELDS =
	"index,name,memory.total,memory.used,utilization.gpu,temperature.gpu,power.draw,power.limit";

export function parseNvidiaSmi(output: string): GpuReadings["gpus"] {
	return output.split("\n").flatMap((line) => {
		const [index, name, ...values] = line.split(",").map((part) => part.trim());
		const id = numberOrNull(index);
		if (id === null || !name) return [];
		const [memory, used, utilization, temperature, power, limit] =
			values.map(numberOrNull);
		return [
			{
				id,
				name,
				memoryMiB: memory ?? null,
				usedMiB: used ?? null,
				utilization: utilization ?? null,
				temperatureC: temperature ?? null,
				powerW: power ?? null,
				powerLimitW: limit ?? null,
			},
		];
	});
}

export function parseAppleGpu(output: string): GpuReadings["apple"] {
	const read = (key: string) =>
		numberOrNull(output.match(new RegExp(`"${key}"=(\\d+)`))?.[1]);
	const used = read("In use system memory");
	const utilization = read("Device Utilization %");
	return used === null && utilization === null
		? null
		: { utilization, usedMiB: used === null ? null : used / MIB };
}

export async function readGpus(): Promise<GpuReadings> {
	const [nvidia, apple] = await Promise.all([
		probe("nvidia-smi", [
			`--query-gpu=${NVIDIA_FIELDS}`,
			"--format=csv,noheader,nounits",
		]),
		platform() === "darwin" && arch() === "arm64"
			? probe("/usr/sbin/ioreg", [
					...["-r", "-d", "1", "-w", "0"],
					...["-c", "IOAccelerator"],
				])
			: null,
	]);
	return {
		gpus: nvidia ? parseNvidiaSmi(nvidia) : [],
		apple: apple ? parseAppleGpu(apple) : null,
	};
}
