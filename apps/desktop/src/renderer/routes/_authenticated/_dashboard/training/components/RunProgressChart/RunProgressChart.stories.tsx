import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { RunProgressChart } from "./RunProgressChart";

const baseline = {
	name: "Baseline",
	samples: [
		{ step: 1, values: { loss: 1.4, learning_rate: 0.01 } },
		{ step: 2, values: { loss: 1.1, learning_rate: 0.008 } },
		{ step: 3, values: { loss: 0.8, learning_rate: 0.006 } },
	],
};

const meta = {
	component: RunProgressChart,
	args: { series: [baseline] },
} satisfies Meta<typeof RunProgressChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Finished: Story = {
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByRole("heading", { name: "Progress" }),
		).toBeVisible();
	},
};
export const Live: Story = { args: { live: true } };
export const Compact: Story = { args: { compact: true, live: true } };
export const Compare: Story = {
	args: {
		series: [
			baseline,
			{
				name: "Candidate",
				samples: [
					{ step: 1, values: { loss: 1.2 } },
					{ step: 2, values: { loss: 0.8 } },
					{ step: 3, values: { loss: 0.5 } },
				],
			},
		],
	},
};
