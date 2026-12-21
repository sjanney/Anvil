import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { expect, within } from "storybook/test";
import { RUNS } from "../../../fixtures";
import { ComputeQueue } from "./ComputeQueue";

const meta = {
	component: ComputeQueue,
	args: {
		runs: [],
		active: 0,
		queued: 0,
		isLoading: false,
		hasError: false,
	},
	decorators: [
		(Story) => (
			<StoryRouter initialPath="/training/compute">
				<div className="max-w-2xl">
					<Story />
				</div>
			</StoryRouter>
		),
	],
} satisfies Meta<typeof ComputeQueue>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {
	play: async ({ canvas }) => {
		await expect(canvas.getByText("Idle")).toBeVisible();
	},
};

export const Active: Story = {
	args: {
		active: 1,
		queued: 1,
		runs: [RUNS[1], RUNS[0], RUNS[2]],
	},
	play: async ({ canvas }) => {
		const rows = within(
			canvas.getByRole("list", { name: "Queue" }),
		).getAllByRole("listitem");
		await expect(rows).toHaveLength(2);
		await expect(rows[0]).toHaveTextContent(RUNS[0].spec.name);
		await expect(rows[1]).toHaveTextContent(RUNS[1].spec.name);
	},
};

export const Loading: Story = { args: { isLoading: true } };
export const Unavailable: Story = { args: { hasError: true } };
