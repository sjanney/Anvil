import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { AnvilRunCardView } from "./AnvilRunCardView";
import {
	FAILED_RUN,
	NOW,
	QUEUED_RUN,
	RUNNING_RUN,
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
	args: { run: QUEUED_RUN },
};

export const Completed: Story = {
	args: {
		run: SUCCEEDED_RUN,
		metrics: SUCCEEDED_METRICS,
		checkpointCount: 3,
		onTry: fn(),
	},
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("0.8731")).toBeVisible();
		await expect(canvas.getByText("2 more metrics")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "Playground" }));
		await expect(args.onTry).toHaveBeenCalledOnce();
		await expect(
			canvas.queryByRole("button", { name: "Cancel run" }),
		).not.toBeInTheDocument();
	},
};

export const Failed: Story = {
	args: { run: FAILED_RUN },
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByText("Exited with code 1"),
		).toBeVisible();
	},
};

export const WithoutActions: Story = {
	args: { onCancel: undefined, onOpen: undefined },
};
