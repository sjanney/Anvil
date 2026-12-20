import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

export interface TrainingSuggestion {
	id: string;
	name: MessageDescriptor;
	description: MessageDescriptor;
	prompt: string;
}

const CLI_HINT =
	"Use the `anvil run` CLI (see `anvil run --help`): write a JSON run spec, launch it with `anvil run launch`, then follow it with `anvil run get` and `anvil run logs` and tell me how it goes.";

export const TRAINING_AGENT_PROMPT = `Help me set up and launch a training run with Anvil. Ask me what I want to train, on which data, and with which base model. Check which GPU I have before you choose settings. ${CLI_HINT}`;

export const TRAINING_SUGGESTIONS: TrainingSuggestion[] = [
	{
		id: "lora",
		name: msg({ message: "Fine-tune with LoRA" }),
		description: msg({
			message: "Adapt a small open model to your own data.",
		}),
		prompt: `Help me fine-tune a small open model with LoRA. Ask me for the base model and my dataset, check my GPU memory, write the training script, and pick settings that fit. ${CLI_HINT}`,
	},
	{
		id: "pretrain",
		name: msg({ message: "Train a tiny model from scratch" }),
		description: msg({
			message: "Pretrain a small language model on a public dataset.",
		}),
		prompt: `Help me pretrain a tiny language model from scratch on a small public dataset such as TinyStories. Keep it small enough for my GPU, save checkpoints, and write validation loss to metrics.json. ${CLI_HINT}`,
	},
	{
		id: "dpo",
		name: msg({ message: "Align with preference data" }),
		description: msg({
			message: "Run DPO on pairs of chosen and rejected answers.",
		}),
		prompt: `Help me run DPO on a preference dataset of chosen and rejected answers. Ask me for the base model and the dataset, and check my GPU memory before you choose settings. ${CLI_HINT}`,
	},
	{
		id: "example",
		name: msg({ message: "Check my setup" }),
		description: msg({
			message: "Run the linear regression example from the Anvil docs.",
		}),
		prompt: `Run Anvil's linear regression example (docs/anvil/starter/linear-regression.json in the Anvil repository) to check that training works on this machine. ${CLI_HINT}`,
	},
];
