import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	LuArrowUpRight,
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
			title: t`Train a tiny model from scratch`,
			icon: LuBraces,
			prompt:
				"Use the bundled Anvil training skill to train a tiny text model from scratch on the built-in sample data. Show me the CPU run plan and wait for my approval. Then report validation loss and save the checkpoint.",
		},
		{
			title: t`Linear regression`,
			icon: LuChartNoAxesCombined,
			prompt:
				"Help me train a linear regression model from scratch. Ask what numeric target and features I want to predict, or offer synthetic data for a quick walkthrough. Prepare train and validation splits, report held-out error, and save a checkpoint. Propose a CPU run and wait for my approval before starting it.",
		},
		{
			title: t`Fine-tune with LoRA`,
			icon: LuLayers,
			prompt:
				"Help me fine-tune a small open model with LoRA. Use the base model I chose, or help me choose one. Ask for my dataset and desired behavior, check the training hardware, and prepare a short run with validation metrics and a checkpoint. Wait for approval before launching.",
		},
		{
			title: t`Align with preference data`,
			icon: LuGitCompare,
			prompt:
				"Help me prepare a preference training run. Ask which base model, preference dataset, and behavior I want to target. Validate the chosen and rejected examples, plan an evaluation against the base model, then propose a small run and wait for approval.",
		},
	];
	return (
		<section className="@container min-w-0 space-y-2.5">
			<h2 className="font-medium text-base tracking-tight">
				<Trans>Start from a template</Trans>
			</h2>
			<ul className="grid grid-cols-1 gap-2 @min-[350px]:grid-cols-2">
				{templates.map(({ title, icon: Icon, prompt }) => (
					<li key={title} className="min-w-0">
						<Button
							type="button"
							variant="outline"
							className="h-full min-h-12 w-full justify-start gap-2.5 whitespace-normal rounded-lg bg-card px-3 py-2 text-left"
							onClick={() => onSelect(prompt)}
						>
							<Icon
								aria-hidden
								className="size-5 shrink-0 text-muted-foreground"
							/>
							<span className="min-w-0 flex-1">{title}</span>
							<LuArrowUpRight
								aria-hidden
								className="size-3.5 shrink-0 text-muted-foreground"
							/>
						</Button>
					</li>
				))}
			</ul>
		</section>
	);
}
