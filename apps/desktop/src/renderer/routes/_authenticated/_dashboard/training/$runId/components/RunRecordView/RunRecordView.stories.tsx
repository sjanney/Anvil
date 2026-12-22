import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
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
			<StoryRouter initialPath="/training/run">
				<div className="fixed inset-0 bg-background">
					<Story />
				</div>
			</StoryRouter>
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
		onOpenFolder: fn(),
		onDelete: fn(),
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
		await expect(canvas.getAllByRole("link", { name: "Try it" })).toHaveLength(
			3,
		);
	},
};

export const WaitingForDisk: Story = {
	args: {
		run: {
			...RUNNING_RECORD,
			status: "queued",
			startedAt: null,
			logTail: "",
			artifacts: { ...RUNNING_RECORD.artifacts, checkpoints: [] },
		},
		wait: {
			reason: "disk",
			neededBytes: 10 * 1024 ** 3,
			freeBytes: 4 * 1024 ** 3,
		},
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText(/of free disk space/)).toBeVisible();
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
