import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	COMPLETED_RECORD,
	FAILED_RECORD,
	RUNNING_RECORD,
} from "renderer/routes/_authenticated/_dashboard/training/fixtures";
import { expect, fn, userEvent, within } from "storybook/test";
import { RecentTrainingRuns } from "./RecentTrainingRuns";

const meta = {
	component: RecentTrainingRuns,
	decorators: [
		(Story) => (
			<div className="w-full max-w-sm">
				<Story />
			</div>
		),
	],
	args: {
		runs: [],
		isLoading: false,
		hasError: false,
		onOpenTraining: fn(),
		onSelectRun: fn(),
		selectedRunId: null,
	},
} satisfies Meta<typeof RecentTrainingRuns>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Populated: Story = {
	args: { runs: [RUNNING_RECORD, COMPLETED_RECORD, FAILED_RECORD] },
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			canvas.getByRole("button", { name: /TinyStories 15M from scratch/ }),
		);
		await expect(args.onSelectRun).toHaveBeenCalledWith(COMPLETED_RECORD.id);
	},
};

export const Empty: Story = {
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("No runs yet")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "View all" }));
		await expect(args.onOpenTraining).toHaveBeenCalledOnce();
	},
};

export const Loading: Story = { args: { isLoading: true } };
export const Unavailable: Story = { args: { hasError: true } };
