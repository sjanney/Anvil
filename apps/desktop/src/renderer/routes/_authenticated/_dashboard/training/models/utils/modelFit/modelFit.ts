import type { TrainingMemory } from "../../../utils/trainingMemory";

/** "tight" means that it loads and leaves too little room for data and gradients. */
export type MemoryFit = "fits" | "tight" | "too-large";

/** Weights, gradients and the two averages of Adam, each in 32-bit. */
const FULL_TRAINING_BYTES = 16;

const fitOf = (bytes: number, memory: TrainingMemory): MemoryFit =>
	bytes <= memory.usableBytes
		? "fits"
		: bytes <= memory.totalBytes
			? "tight"
			: "too-large";

export function modelFit(
	weightBytes: number,
	memory: TrainingMemory,
	/** By default the weights count as 16-bit. A quantized model has more of them. */
	parameters = weightBytes / 2,
) {
	const fullTrainingBytes = parameters * FULL_TRAINING_BYTES;
	return {
		weights: fitOf(weightBytes, memory),
		roomBytes: Math.max(0, memory.usableBytes - weightBytes),
		reservedBytes: memory.totalBytes - memory.usableBytes,
		fullTrainingBytes,
		fullTraining: fitOf(fullTrainingBytes, memory),
	};
}
