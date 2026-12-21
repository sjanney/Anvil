import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent } from "storybook/test";
import {
	FAILED_RUN,
	SUCCEEDED_METRICS,
	SUCCEEDED_RUN,
} from "../AnvilRunCardView/fixtures";
import { AnvilRunRowView } from "./AnvilRunRowView";

const meta = {
	component: AnvilRunRowView,
	args: {
		run: SUCCEEDED_RUN,
		metrics: SUCCEEDED_METRICS,
		previousBest: 1.2,
		onExpand: fn(),
	},
} satisfies Meta<typeof AnvilRunRowView>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Finished: Story = {
	play: async ({ canvas, args }) => {
		await expect(canvas.getByText("1.184")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: /Llama 3.2 1B/ }));
		await expect(args.onExpand).toHaveBeenCalledOnce();
	},
};

export const Failed: Story = {
	args: { run: FAILED_RUN, metrics: null, previousBest: null },
};
