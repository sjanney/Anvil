import type { TrainingCompute } from "@anvil/core";
import { loadedBytes } from "../hubModel";

const MIB = 1024 ** 2;
/** What the system, the data and the adapter need next to the weights. */
const USABLE_SHARE = 0.7;

/** The largest model, in parameters, that this machine can fine-tune with an adapter. */
export function fitParameters(
	compute: Pick<TrainingCompute, "gpus" | "memoryBytes"> | null | undefined,
): number | null {
	if (!compute) return null;
	const gpuBytes = Math.max(
		0,
		...compute.gpus.map(({ memoryMiB }) => (memoryMiB ?? 0) * MIB),
	);
	const memory = gpuBytes || compute.memoryBytes;
	return memory
		? Math.floor((memory * USABLE_SHARE) / loadedBytes(1) / 1e8) * 1e8
		: null;
}
