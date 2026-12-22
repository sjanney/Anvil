import { loadedBytes } from "../hubModel";
import { trainingMemory } from "../trainingMemory";

/** The largest model, in parameters, that this machine can fine-tune with an adapter. */
export function fitParameters(
	compute: Parameters<typeof trainingMemory>[0],
): number | null {
	const memory = trainingMemory(compute);
	return memory && Math.floor(memory.usableBytes / loadedBytes(1) / 1e8) * 1e8;
}
