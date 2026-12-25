export const LORA_RANKS = [4, 8, 16, 32, 64] as const;
/** The built-in recipe uses this rank by default. */
export const DEFAULT_LORA_RANK = 16;
/** PEFT and MLX save an adapter in 32-bit. */
const ADAPTER_BYTES = 4;

export interface LoraShape {
	/** All values of the model. */
	parameters: number;
	/** Inputs plus outputs of each layer that the built-in recipe trains, summed. */
	width: number;
}

/** LoRA adds two matrices to a layer: inputs by rank, and rank by outputs. */
export function loraRankEffect({ parameters, width }: LoraShape, rank: number) {
	const trained = width * rank;
	return {
		rank,
		trainedValues: trained,
		/** Trained values as a share of the model's own. */
		share: trained / parameters,
		adapterBytes: trained * ADAPTER_BYTES,
	};
}

/** What the CLI and the agent tool answer. The chat draws its card from the first three fields. */
export function loraRankAnswer(model: string, shape: LoraShape, rank: number) {
	const ranks = [...new Set([...LORA_RANKS, rank])].sort((a, b) => a - b);
	return {
		anvilCard: "lora-rank" as const,
		model,
		rank,
		modelValues: shape.parameters,
		ranks: ranks.map((option) => loraRankEffect(shape, option)),
	};
}
