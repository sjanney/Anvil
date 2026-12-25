import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { DataCheckReport } from "./DataCheckReport";

const CLEAN = {
	state: "checked" as const,
	rows: 300,
	usable: 300,
	limited: false,
	problems: [],
	labels: [],
};

const meta = {
	component: DataCheckReport,
	decorators: [
		(Story) => (
			<div className="max-w-xl">
				<Story />
			</div>
		),
	],
	args: { check: CLEAN },
} satisfies Meta<typeof DataCheckReport>;
export default meta;

type Story = StoryObj<typeof meta>;

export const NoProblems: Story = {
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByText(/Anvil found no problems/),
		).toBeVisible();
	},
};

export const Problems: Story = {
	args: {
		check: {
			...CLEAN,
			usable: 298,
			problems: [
				{ kind: "copy", rows: 288, examples: [13, 14, 15, 16, 17] },
				{ kind: "empty_content", rows: 2, examples: [40, 41] },
				{ kind: "email", rows: 1, examples: [7] },
			],
			labels: [
				{ label: "bug", rows: 280 },
				{ label: "question", rows: 18 },
			],
		},
	},
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByText("Copies of another row"),
		).toBeVisible();
		await expect(canvas.getByText(/First rows: 13, 14/)).toBeVisible();
		await expect(canvas.getByText("Rows: 7")).toBeVisible();
		await expect(canvas.getByText("Most answers are “bug”")).toBeVisible();
	},
};
