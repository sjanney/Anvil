import type { TrainingCompute } from "@anvil/core";

const MIB = 1024 ** 2;
/** What the system, the data and the adapter need next to the weights. */
const USABLE_SHARE = 0.7;

export interface TrainingMemory {
	kind: "gpu" | "apple" | "cpu";
	/** The name of the GPU. */
	name: string | null;
	totalBytes: number;
	/** The part that a model can fill and still train. */
	usableBytes: number;
}

/** The memory that one training run gets: the largest GPU, or the main memory without one. */
export function trainingMemory(
	compute:
		| (Pick<TrainingCompute, "gpus" | "memoryBytes"> &
				Partial<Pick<TrainingCompute, "appleGpu">>)
		| null
		| undefined,
): TrainingMemory | null {
	if (!compute) return null;
	const [gpu] = compute.gpus.toSorted(
		(a, b) => (b.memoryMiB ?? 0) - (a.memoryMiB ?? 0),
	);
	const gpuBytes = (gpu?.memoryMiB ?? 0) * MIB;
	const totalBytes = gpuBytes || compute.memoryBytes;
	if (!totalBytes) return null;
	return {
		kind: gpuBytes ? "gpu" : compute.appleGpu ? "apple" : "cpu",
		name: (gpuBytes ? gpu?.name : compute.appleGpu?.name) ?? null,
		totalBytes,
		usableBytes: totalBytes * USABLE_SHARE,
	};
}
