import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent } from "storybook/test";
import { EXPERIMENT } from "../../../../fixtures";
import { ExperimentRecordView } from "./ExperimentRecordView";

const { best, baseline } = EXPERIMENT.results;

const meta = {
	component: ExperimentRecordView,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="fixed inset-0 bg-background">
				<Story />
			</div>
		),
	],
	args: {
		experiment: EXPERIMENT,
		isStopping: false,
		isAskingAgent: false,
		onBack: fn(),
		onStop: fn(),
		onAskAgent: fn(),
		onSaveReport: fn(),
		onRepeatSeeds: fn(),
		onOpenRun: fn(),
		onCompare: fn(),
	},
} satisfies Meta<typeof ExperimentRecordView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Active: Story = {
	play: async ({ canvas, args }) => {
		await expect(
			canvas.getByText(/is better than the baseline: /),
		).toBeVisible();
		await userEvent.click(
			canvas.getByRole("button", { name: "Stop experiment" }),
		);
		await expect(args.onStop).toHaveBeenCalledOnce();
	},
};

export const ScoredWithATestSet: Story = {
	args: { experiment: { ...EXPERIMENT, testSet: "math@2" } },
	play: async ({ canvas }) => {
		await expect(canvas.getByText(/The test set math@2 scores/)).toBeVisible();
	},
};

export const NeedsMoreSeeds: Story = {
	args: {
		experiment: {
			...EXPERIMENT,
			results: {
				...EXPERIMENT.results,
				best: best && { ...best, seeds: 1 },
				baseline: baseline && { ...baseline, seeds: 1 },
				verdict: "unproven",
				targetMet: false,
				candidates: EXPERIMENT.results.candidates.map((candidate) => ({
					...candidate,
					seeds: 1,
				})),
			},
		},
	},
	play: async ({ canvas, args }) => {
		await expect(canvas.getByText(/Repeat both with 2/)).toBeVisible();
		await userEvent.click(
			canvas.getByRole("button", { name: "Run more seeds" }),
		);
		await expect(args.onRepeatSeeds).toHaveBeenCalledOnce();
	},
};

export const TooCloseToCall: Story = {
	args: {
		experiment: {
			...EXPERIMENT,
			results: {
				...EXPERIMENT.results,
				verdict: "unproven",
				reason: "close",
				seedsNeeded: 4,
			},
		},
	},
	play: async ({ canvas }) => {
		await expect(
			canvas.getByText(/needs to settle this: about 4/),
		).toBeVisible();
		await expect(
			canvas.getByRole("button", { name: "Run more seeds" }),
		).toBeVisible();
	},
};

export const WrongMetricName: Story = {
	args: {
		experiment: {
			...EXPERIMENT,
			metric: "val_loss",
			results: {
				best: null,
				baseline: null,
				verdict: null,
				targetMet: false,
				candidates: [],
				otherMetrics: ["train_loss", "validation_loss"],
			},
		},
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText(/has the metric val_loss/)).toBeVisible();
	},
};

export const Finished: Story = {
	args: {
		experiment: {
			...EXPERIMENT,
			status: "achieved",
			conclusion:
				"Rank 16 lowers the validation loss from 0.72 to 0.64 with both seeds. A larger rank did not help.",
		},
	},
};

export const NoRuns: Story = {
	args: {
		experiment: {
			...EXPERIMENT,
			budget: { runsLeft: 10, msLeft: 240 * 60_000 },
			results: {
				best: null,
				baseline: null,
				verdict: null,
				targetMet: false,
				candidates: [],
			},
			runs: [],
		},
	},
};
