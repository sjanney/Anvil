import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import {
	COMPLETED_RECORD,
	FAILED_RECORD,
	NOW,
	RUNNING_RECORD,
} from "../../../fixtures";
import { RunRecordView } from "./RunRecordView";

const meta = {
	component: RunRecordView,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="fixed inset-0 bg-background">
				<Story />
			</div>
		),
	],
	args: {
		run: RUNNING_RECORD,
		projectName: "support-bot",
		now: NOW,
		isCanceling: false,
		isAskingAgent: false,
		onBack: fn(),
		onCancel: fn(),
		onAskAgent: fn(),
	},
} satisfies Meta<typeof RunRecordView>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Running: Story = {
	play: async ({ canvasElement, args }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Cancel run" }),
		);
		await expect(args.onCancel).toHaveBeenCalledOnce();
	},
};

export const Completed: Story = {
	args: { run: COMPLETED_RECORD, projectName: "tiny-stories" },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => expect(canvas.getByText("412M")).toBeVisible());
		await expect(
			canvas.queryByRole("button", { name: "Cancel run" }),
		).not.toBeInTheDocument();
	},
};

export const Failed: Story = {
	args: { run: FAILED_RECORD },
	play: async ({ canvasElement, args }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Fix and rerun" }),
		);
		await expect(args.onAskAgent).toHaveBeenCalledOnce();
	},
};
