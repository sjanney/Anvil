import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { RunDetails } from "./RunDetails";

const meta = {
	component: RunDetails,
	decorators: [
		(Story) => (
			<div className="max-w-xl p-6">
				<Story />
			</div>
		),
	],
	args: {
		name: "Linear regression",
		status: "running",
		logTail: "epoch 10: loss=0.0032",
		logTruncated: false,
		artifacts: {
			path: "/home/alex/.anvil/local/runs/linear-regression",
			metrics: null,
			checkpoints: [],
		},
		onCancel: fn(),
		onResume: fn(),
	},
} satisfies Meta<typeof RunDetails>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Running: Story = {
	play: async ({ canvasElement, args }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Cancel" }),
		);
		await expect(args.onCancel).toHaveBeenCalledOnce();
	},
};

export const Completed: Story = {
	args: {
		status: "succeeded",
		artifacts: {
			...meta.args.artifacts,
			metrics: { validation_loss: 0.0029 },
			checkpoints: ["model.json"],
		},
	},
	play: async ({ canvasElement, args }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Resume" }),
		);
		await expect(args.onResume).toHaveBeenCalledWith("model.json");
	},
};

export const Failed: Story = {
	args: { status: "failed", logTail: "python3: can't open file 'train.py'" },
};
