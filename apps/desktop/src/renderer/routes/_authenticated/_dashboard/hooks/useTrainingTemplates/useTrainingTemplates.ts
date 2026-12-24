import { useLingui } from "@lingui/react/macro";
import type { IconType } from "react-icons";
import {
	LuBraces,
	LuChartNoAxesCombined,
	LuGitCompare,
	LuLayers,
} from "react-icons/lu";

export interface TrainingTemplate {
	title: string;
	description: string;
	icon: IconType;
	/** What the agent gets. It is not translated. */
	prompt: string;
}

export function useTrainingTemplates(): TrainingTemplate[] {
	const { t } = useLingui();
	return [
		{
			title: t`Fine-tune with LoRA`,
			description: t`Teach an open model your style or task from examples.`,
			icon: LuLayers,
			prompt:
				"Help me fine-tune a small open model with LoRA. Use the base model I chose, or help me choose one. Ask for my dataset and desired behavior, and check the training hardware and the data. Use the built-in LoRA recipe (`run_fine_tune` or `anvil run fine-tune`) unless the task needs another method. Launch a short run when the data is ready, then compare the validation loss before and after and report the results.",
		},
		{
			title: t`Align with preference data`,
			description: t`Use pairs of better and worse answers.`,
			icon: LuGitCompare,
			prompt:
				"Help me prepare a preference training run. Ask which base model, preference dataset, and behavior I want to target. Validate the chosen and rejected examples and plan an evaluation against the base model. Then launch a small run and report the results.",
		},
		{
			title: t`Train a tiny model from scratch`,
			description: t`A quick first run on built-in text. No GPU needed.`,
			icon: LuBraces,
			prompt:
				"Use the bundled Anvil training skill to train a tiny text model from scratch on the built-in sample data. Launch it on the CPU, then report validation loss and save the checkpoint.",
		},
		{
			title: t`Linear regression`,
			description: t`Predict a number from columns of data.`,
			icon: LuChartNoAxesCombined,
			prompt:
				"Help me train a linear regression model from scratch. Ask what numeric target and features I want to predict, or offer synthetic data for a quick walkthrough. Prepare train and validation splits, launch a CPU run, report held-out error, and save a checkpoint.",
		},
	];
}
