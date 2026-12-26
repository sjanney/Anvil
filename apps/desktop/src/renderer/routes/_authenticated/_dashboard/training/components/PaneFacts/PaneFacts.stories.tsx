import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { PaneFacts } from "./PaneFacts";

const meta = {
	component: PaneFacts,
	args: {
		facts: [
			{
				key: "loss",
				isMain: true,
				label: "Validation loss",
				value: "0.64",
				note: "−0.02",
				isGood: true,
			},
			{ key: "duration", label: "Duration", value: "24m" },
			{ key: "cost", label: "Cost", value: null },
			{ key: "compute", label: "Compute", value: "GPU 0" },
		],
	},
} satisfies Meta<typeof PaneFacts>;
export default meta;

type Story = StoryObj<typeof meta>;

export const LeavesOutWhatIsNotKnown: Story = {
	play: async ({ canvas }) => {
		await expect(canvas.getByText("Duration")).toBeVisible();
		await expect(canvas.queryByText("Cost")).not.toBeInTheDocument();
	},
};

export const Narrow: Story = {
	decorators: [
		(Story) => (
			<div className="w-72">
				<Story />
			</div>
		),
	],
};
