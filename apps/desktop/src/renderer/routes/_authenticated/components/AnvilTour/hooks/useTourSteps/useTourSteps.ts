import { useLingui } from "@lingui/react/macro";
import type { LinkProps } from "@tanstack/react-router";

export interface TourStep {
	/** The page that the step shows. */
	to: NonNullable<LinkProps["to"]>;
	title: string;
	text: string;
}

export function useTourSteps(): TourStep[] {
	const { t } = useLingui();
	return [
		{
			to: "/training",
			title: t`Train a model`,
			text: t`Every training run is on this page. Start one from a template or from your own script, and watch the loss fall while it trains.`,
		},
		{
			to: "/new-workspace",
			title: t`Ask an agent`,
			text: t`Tell Claude Code or Codex what you want to improve. It can start runs, read the results and suggest what to try next.`,
		},
		{
			to: "/training/experiments",
			title: t`Search for a better result`,
			text: t`Set a goal and a budget. An agent tries ideas and repeats the good ones with other seeds, so a lucky result does not count as better.`,
		},
		{
			to: "/training/playground",
			title: t`Test a model`,
			text: t`Ask the same question to your model and to the model it started from. Evals ask many questions and count the right answers.`,
		},
		{
			to: "/training/models",
			title: t`Find models and data`,
			text: t`Search Hugging Face for a model or a dataset. Anvil says which models fit on this computer.`,
		},
		{
			to: "/training/compute",
			title: t`Choose where to train`,
			text: t`Train on this computer, on your own machines over SSH, or on a rented GPU with a spending limit. Nothing that costs money starts before you approve it.`,
		},
		{
			to: "/training/teams",
			title: t`Let agents work together`,
			text: t`Split a large job between agents. Each worker gets its own workspace, and you can follow all of them on one page.`,
		},
		{
			to: "/training",
			title: t`Start your first run`,
			text: t`The tiny text model trains on this computer and needs no GPU. Open it, check the settings and start.`,
		},
	];
}
