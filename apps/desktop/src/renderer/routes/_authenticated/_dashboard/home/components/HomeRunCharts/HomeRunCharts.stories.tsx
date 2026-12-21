import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { COMPLETED_RECORD, NOW, RUNS } from "../../../training/fixtures";
import { HomeRunCharts } from "./HomeRunCharts";

const meta = {
	component: HomeRunCharts,
	args: { now: new Date(NOW), runs: RUNS, run: COMPLETED_RECORD },
	decorators: [
		(Story) => (
			<div className="@container w-full max-w-4xl p-4">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof HomeRunCharts>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RunHistoryAndDuration: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(
			canvas.getByRole("heading", { name: "Run history" }),
		).toBeVisible();
		await expect(
			canvas.getByRole("heading", { name: "Duration" }),
		).toBeVisible();
	},
};

export const WithTrainingProgress: Story = {
	args: {
		run: {
			...COMPLETED_RECORD,
			progress: {
				checkpoints: [],
				samples: [
					{ step: 1, values: { loss: 3.2 } },
					{ step: 2, values: { loss: 1.9 } },
				],
			},
		},
	},
};

export const Empty: Story = { args: { runs: [], run: null } };
