import { Trans, useLingui } from "@lingui/react/macro";
import {
	LuBraces,
	LuChartNoAxesCombined,
	LuGitCompare,
	LuLayers,
} from "react-icons/lu";

export function TrainingTemplates({
	onSelect,
}: {
	onSelect: (prompt: string) => void;
}) {
	const { t } = useLingui();
	const templates = [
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
	return (
		<section className="@container min-w-0 space-y-2.5">
			<h2 className="font-medium text-base">
				<Trans>Start from a template</Trans>
			</h2>
			<ul className="grid grid-cols-1 gap-2 @min-[460px]:grid-cols-2">
				{templates.map(({ title, description, icon: Icon, prompt }) => (
					<li key={title} className="min-w-0">
						<button
							type="button"
							className="flex h-full w-full min-w-0 items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left hover:bg-fill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
							onClick={() => onSelect(prompt)}
						>
							<Icon
								aria-hidden
								className="mt-0.5 size-4 shrink-0 text-muted-foreground"
							/>
							<span className="min-w-0">
								<span className="block font-medium text-sm">{title}</span>
								<span className="block text-muted-foreground text-xs">
									{description}
								</span>
							</span>
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}
