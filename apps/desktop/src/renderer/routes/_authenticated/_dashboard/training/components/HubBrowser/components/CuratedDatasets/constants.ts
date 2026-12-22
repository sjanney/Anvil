import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

/** Datasets that the fine-tuning recipe can read as they are. */
export const CURATED_DATASETS: { id: string; purpose: MessageDescriptor }[] = [
	{
		id: "HuggingFaceTB/smoltalk",
		purpose: msg`General chat, good for a small assistant`,
	},
	{ id: "yahma/alpaca-cleaned", purpose: msg`Follow short instructions` },
	{
		id: "bitext/Bitext-customer-support-llm-chatbot-training-dataset",
		purpose: msg`Customer support answers`,
	},
	{ id: "openai/gsm8k", purpose: msg`School math, step by step` },
	{
		id: "trl-lib/Capybara",
		purpose: msg`Conversations with more than one turn`,
	},
	{
		id: "roneneldan/TinyStories",
		purpose: msg`Short stories in simple English`,
	},
];
