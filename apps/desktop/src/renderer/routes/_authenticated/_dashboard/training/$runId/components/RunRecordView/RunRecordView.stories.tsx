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
		isRelaunching: false,
		isAskingAgent: false,
		onBack: fn(),
		onCancel: fn(),
		onResume: fn(),
		onRunAgain: fn(),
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
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await waitFor(() => expect(canvas.getByText("412M")).toBeVisible());
		await userEvent.click(canvas.getByRole("button", { name: "Run again" }));
		await expect(args.onRunAgain).toHaveBeenCalledOnce();
		await expect(
			canvas.queryByRole("button", { name: "Cancel run" }),
		).not.toBeInTheDocument();
	},
};

export const StoppedWithCheckpoint: Story = {
	args: { run: { ...RUNNING_RECORD, status: "interrupted" } },
	play: async ({ canvas, args }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Resume" }));
		await expect(args.onResume).toHaveBeenCalledOnce();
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
