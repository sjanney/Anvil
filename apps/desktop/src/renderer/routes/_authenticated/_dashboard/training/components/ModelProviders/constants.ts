export interface ModelProvider {
	/** The Hugging Face organization. */
	author: string;
	name: string;
	family: string;
	/** Narrows an organization that also publishes unrelated models. */
	search?: string;
}

export const MODEL_PROVIDERS: readonly ModelProvider[] = [
	{ author: "Qwen", name: "Alibaba", family: "Qwen" },
	{ author: "meta-llama", name: "Meta", family: "Llama" },
	{ author: "google", name: "Google", family: "Gemma", search: "gemma" },
	{ author: "mistralai", name: "Mistral AI", family: "Mistral, Ministral" },
	{ author: "microsoft", name: "Microsoft", family: "Phi", search: "phi" },
	{ author: "deepseek-ai", name: "DeepSeek", family: "DeepSeek V, R1" },
	{
		author: "HuggingFaceTB",
		name: "Hugging Face",
		family: "SmolLM",
		search: "smollm",
	},
	{ author: "allenai", name: "Ai2", family: "OLMo", search: "olmo" },
];
