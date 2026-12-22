import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { expect, within } from "storybook/test";
import { RUNS } from "../../../fixtures";
import { ComputeQueue } from "./ComputeQueue";

const meta = {
	component: ComputeQueue,
	args: { runs: [], waits: new Map(), isLoading: false, hasError: false },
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
		await expect(canvas.getByText(/Nothing is running/)).toBeVisible();
	},
};

export const Active: Story = {
	args: {
		runs: [RUNS[1], RUNS[0], RUNS[2]],
		waits: new Map([
			[RUNS[1].id, { reason: "gpu", neededBytes: null, freeBytes: null }],
		]),
	},
	play: async ({ canvas }) => {
		const rows = within(
			canvas.getByRole("list", { name: "Running and queued" }),
		).getAllByRole("listitem");
		await expect(rows).toHaveLength(2);
		await expect(rows[0]).toHaveTextContent(RUNS[0].spec.name);
		await expect(rows[1]).toHaveTextContent("Starts when a GPU is free");
	},
};

export const Loading: Story = { args: { isLoading: true } };
export const Unavailable: Story = { args: { hasError: true } };
