import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@superset/ui/button";
import { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { AnvilRunCardView } from "./AnvilRunCardView";
import {
	FAILED_RUN,
	NOW,
	OVERFITTING_SAMPLES,
	QUEUED_RUN,
	RUNNING_RUN,
	SAMPLES,
	SUCCEEDED_METRICS,
	SUCCEEDED_RUN,
} from "./fixtures";

const meta = {
	component: AnvilRunCardView,
	decorators: [
		(Story) => (
			<div className="max-w-xl p-6">
				<Story />
			</div>
		),
	],
	args: {
		run: RUNNING_RUN,
		metrics: null,
		checkpointCount: 0,
		now: NOW,
		onCancel: fn(),
		onOpen: fn(),
	},
} satisfies Meta<typeof AnvilRunCardView>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Running: Story = {
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("12m")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "Cancel run" }));
		await expect(args.onCancel).toHaveBeenCalledOnce();
	},
};

export const Queued: Story = {
	args: { run: QUEUED_RUN, waitingFor: "Llama 3.2 1B · LoRA rank 16" },
	play: async ({ canvas }) => {
		await expect(canvas.getByText(/Starts after Llama/)).toBeVisible();
	},
};

export const WaitsForDiskSpace: Story = {
	args: {
		run: QUEUED_RUN,
		wait: { reason: "disk", neededBytes: 1e10, freeBytes: 5.4e9 },
	},
	play: async ({ canvas }) => {
		await expect(
			canvas.getByText(/Needs 10 GB of free disk space/),
		).toBeVisible();
	},
};

export const Completed: Story = {
	args: {
		run: SUCCEEDED_RUN,
		metrics: SUCCEEDED_METRICS,
		checkpointCount: 3,
		previousBest: 1.2,
		samples: SAMPLES,
		onTry: fn(),
		onSuggestNext: fn(),
	},
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("0.8731")).toBeVisible();
		await expect(canvas.getByText("+1 more")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "Playground" }));
		await expect(args.onTry).toHaveBeenCalledOnce();
		await expect(
			canvas.queryByRole("button", { name: "Cancel run" }),
		).not.toBeInTheDocument();
	},
};

export const Live: Story = { args: { samples: SAMPLES } };

export const LiveWithBothLosses: Story = {
	args: {
		samples: OVERFITTING_SAMPLES,
		checkpointCount: 6,
		bestCheckpoint: { step: 120, validationLoss: 1.6 },
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(canvas.getByText("Training loss")).toBeVisible();
		await expect(canvas.getByText("Validation loss")).toBeVisible();
		await expect(
			canvas.getByText(/best at step 120, validation loss 1.6/),
		).toBeVisible();
		await waitFor(() =>
			expect(
				canvasElement.querySelectorAll("path.recharts-line-curve"),
			).toHaveLength(2),
		);
	},
};

export const FinishesWhileShown: Story = {
	args: { onSuggestNext: fn() },
	render: function Render(args) {
		const [step, setStep] = useState(3);
		const done = step > SAMPLES.length;
		return (
			<div className="space-y-3">
				<AnvilRunCardView
					{...args}
					run={done ? SUCCEEDED_RUN : RUNNING_RUN}
					metrics={done ? SUCCEEDED_METRICS : null}
					samples={SAMPLES.slice(0, step)}
					previousBest={1.2}
				/>
				<Button size="sm" onClick={() => setStep(step + 1)}>
					Next step
				</Button>
			</div>
		);
	},
	play: async ({ canvas }) => {
		const next = canvas.getByRole("button", { name: "Next step" });
		for (let step = 3; step <= SAMPLES.length; step++) {
			await userEvent.click(next);
		}
		await waitFor(() => expect(canvas.getByText("Completed")).toBeVisible());
		await expect(canvas.getByText("0.8731")).toBeVisible();
	},
};

export const Stopping: Story = {
	args: { run: { ...RUNNING_RUN, status: "canceling" }, samples: SAMPLES },
	play: async ({ canvas }) => {
		await expect(canvas.getByText(/Saving a checkpoint/)).toBeVisible();
		await expect(
			canvas.queryByRole("button", { name: "Cancel run" }),
		).not.toBeInTheDocument();
	},
};

export const Failed: Story = {
	args: { run: FAILED_RUN, onFix: fn() },
	play: async ({ canvas, args }) => {
		await expect(canvas.getByText("The GPU ran out of memory.")).toBeVisible();
		await userEvent.click(
			canvas.getByRole("button", { name: "Fix and rerun" }),
		);
		await expect(args.onFix).toHaveBeenCalledOnce();
	},
};

export const FailedForUnknownReason: Story = {
	args: { run: { ...FAILED_RUN, logTail: "" } },
	play: async ({ canvas }) => {
		await expect(canvas.getByText("Exited with code 1")).toBeVisible();
	},
};

export const WithoutActions: Story = {
	args: { onCancel: undefined, onOpen: undefined },
};
