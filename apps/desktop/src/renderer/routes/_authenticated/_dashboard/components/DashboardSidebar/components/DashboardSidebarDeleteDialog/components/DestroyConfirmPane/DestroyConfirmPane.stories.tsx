import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor, within } from "storybook/test";
import { DestroyConfirmPane } from "./DestroyConfirmPane";

const meta = {
	component: DestroyConfirmPane,
	args: {
		open: true,
		onOpenChange: fn(),
		workspaceName: "support-replies",
		deleteBranch: false,
		onDeleteBranchChange: fn(),
		hasChanges: false,
		hasUnpushedCommits: false,
		canConfirm: true,
		blockingReason: null,
		onConfirm: fn(),
		confirmLabel: "Delete",
	},
} satisfies Meta<typeof DestroyConfirmPane>;

export default meta;
type Story = StoryObj<typeof meta>;

const shows = async (text: string | RegExp) => {
	const dialog = await within(document.body).findByRole("alertdialog");
	await waitFor(() => expect(within(dialog).getByText(text)).toBeVisible());
};

export const OneTrainingRun: Story = {
	args: {
		activeRuns: ["support-replies-lora"],
		confirmLabel: "Stop training and delete",
	},
	play: () => shows(/cancels the training run "support-replies-lora"/),
};

export const TrainingRunsAndChanges: Story = {
	args: {
		hasChanges: true,
		hasUnpushedCommits: true,
		activeRuns: ["rank-8", "rank-16", "rank-32"],
		confirmLabel: "Stop training and delete",
	},
	play: () => shows(/cancels 3 training runs/),
};
