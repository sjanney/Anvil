import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent } from "storybook/test";
import { TrainingSetupNotice } from "./TrainingSetupNotice";

const meta = {
	component: TrainingSetupNotice,
	args: {
		status: { state: "idle", problem: null, detail: null, isReady: false },
		isBusy: false,
		error: null,
		onStart: fn(),
		onCancel: fn(),
	},
} satisfies Meta<typeof TrainingSetupNotice>;
export default meta;

type Story = StoryObj<typeof meta>;

export const MissingPackages: Story = {
	play: async ({ args, canvas }) => {
		await userEvent.click(
			await canvas.findByRole("button", { name: "Set up training" }),
		);
		await expect(args.onStart).toHaveBeenCalled();
	},
};

export const Installing: Story = {
	args: {
		status: {
			state: "running",
			problem: null,
			detail: "Downloading torch-2.16.0-cp313-cp313-manylinux.whl (547.2 MB)",
			isReady: false,
		},
	},
	play: async ({ args, canvas }) => {
		await expect(await canvas.findByText(/Downloading torch/)).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "Cancel" }));
		await expect(args.onCancel).toHaveBeenCalled();
	},
};

export const NoPython: Story = {
	args: {
		status: {
			state: "failed",
			problem: "python",
			detail: null,
			isReady: false,
		},
	},
	play: async ({ canvas }) => {
		await expect(await canvas.findByText(/Python 3.10 or newer/)).toBeVisible();
		await expect(
			canvas.getByRole("button", { name: "Try again" }),
		).toBeVisible();
	},
};

export const PipFailed: Story = {
	args: {
		status: {
			state: "failed",
			problem: "other",
			detail: "ERROR: No matching distribution found for torch",
			isReady: false,
		},
	},
};

export const Ready: Story = {
	args: {
		showsReady: true,
		status: { state: "done", problem: null, detail: null, isReady: true },
	},
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByText("This Python has the packages for fine-tuning."),
		).toBeVisible();
		await expect(canvas.queryByRole("button")).not.toBeInTheDocument();
	},
};
