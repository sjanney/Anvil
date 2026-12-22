import type { TrainingCompute } from "@anvil/core";
import type { TrainingRunRow } from "../../../types";

const MIB = 1024 ** 2;

/** Something on this machine that a run can train on. */
export interface Processor {
	/** Also the name of its page in the URL. */
	id: string;
	/** The name of its readings in the GPU history. Null when nothing measures it. */
	historyId: string | null;
	kind: "gpu" | "apple" | "cpu";
	index: number | null;
	name: string | null;
	/** From 0 to 100. */
	utilization: number | null;
	usedBytes: number | null;
	totalBytes: number | null;
	temperatureC: number | null;
	powerW: number | null;
	powerLimitW: number | null;
}

const UNMEASURED = {
	index: null,
	utilization: null,
	usedBytes: null,
	temperatureC: null,
	powerW: null,
	powerLimitW: null,
};

const toBytes = (mib: number | null | undefined) =>
	mib === null || mib === undefined ? null : mib * MIB;

/** The NVIDIA GPUs and the CPU, or the one chip of a machine without such a GPU. */
export function processors(
	compute: Pick<
		TrainingCompute,
		"gpus" | "appleGpu" | "processor" | "memoryBytes"
	>,
): Processor[] {
	const { gpus, appleGpu, processor, memoryBytes } = compute;
	if (gpus.length === 0 && appleGpu)
		return [
			{
				...UNMEASURED,
				id: "apple",
				historyId: "apple",
				kind: "apple",
				name: appleGpu.name,
				utilization: appleGpu.utilization ?? null,
				usedBytes: toBytes(appleGpu.usedMiB),
				totalBytes: memoryBytes,
			},
		];
	return [
		...gpus.map((gpu) => ({
			id: `gpu-${gpu.id}`,
			historyId: String(gpu.id),
			kind: "gpu" as const,
			index: gpu.id,
			name: gpu.name,
			utilization: gpu.utilization,
			usedBytes: toBytes(gpu.usedMiB),
			totalBytes: toBytes(gpu.memoryMiB),
			temperatureC: gpu.temperatureC ?? null,
			powerW: gpu.powerW ?? null,
			powerLimitW: gpu.powerLimitW ?? null,
		})),
		{
			...UNMEASURED,
			id: "cpu",
			historyId: null,
			kind: "cpu",
			name: processor?.name ?? null,
			totalBytes: memoryBytes,
		},
	];
}

/** The processors that a run uses, or can get while it waits. */
export function processorsOfRun(
	{ spec, assignedGpuIds }: Pick<TrainingRunRow, "spec" | "assignedGpuIds">,
	all: readonly Processor[],
): string[] {
	const ids = assignedGpuIds?.length ? assignedGpuIds : spec.gpuIds;
	const gpus = all.filter(({ kind }) => kind === "gpu");
	if (ids.length > 0)
		return gpus
			.filter(({ index }) => index !== null && ids.includes(index))
			.map(({ id }) => id);
	if (spec.gpuCount) return gpus.map(({ id }) => id);
	const other = all.find(({ kind }) => kind !== "gpu");
	return other ? [other.id] : [];
}

export const isBusy = ({ status }: Pick<TrainingRunRow, "status">) =>
	status === "running" || status === "canceling";
