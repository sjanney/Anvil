import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { ArchiveActiveRunsDialog } from "./ArchiveActiveRunsDialog";

const meta = {
	component: ArchiveActiveRunsDialog,
	args: {
		names: ["support-replies-lora"],
		onCancel: fn(),
		onStop: fn(),
		onKeepTraining: fn(),
	},
} satisfies Meta<typeof ArchiveActiveRunsDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const openDialog = async () => {
	const dialog = await within(document.body).findByRole("alertdialog");
	await waitFor(() => expect(dialog).toBeVisible());
	return dialog;
};

export const OneRun: Story = {
	play: async ({ args }) => {
		const dialog = await openDialog();
		await expect(
			within(dialog).getByText("support-replies-lora"),
		).toBeVisible();
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Archive and keep training" }),
		);
		await expect(args.onKeepTraining).toHaveBeenCalledTimes(1);
		await expect(args.onStop).not.toHaveBeenCalled();
	},
};

export const ManyRuns: Story = {
	args: {
		names: Array.from({ length: 12 }, (_, index) => `sweep-rank-${index + 1}`),
	},
	play: async ({ args }) => {
		const dialog = await openDialog();
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Stop training and archive" }),
		);
		await expect(args.onStop).toHaveBeenCalledTimes(1);
		await expect(args.onKeepTraining).not.toHaveBeenCalled();
	},
};
