import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { UpdateButtonView } from "./UpdateButtonView";

const meta = {
	title: "Desktop/UpdateButton",
	component: UpdateButtonView,
	args: { phase: "ready", version: "2.0.24", onActivate: fn() },
} satisfies Meta<typeof UpdateButtonView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {
	play: async ({ canvasElement, args }) => {
		await userEvent.click(within(canvasElement).getByRole("button"));
		await expect(args.onActivate).toHaveBeenCalledOnce();
	},
};

export const ReadyIconOnly: Story = { args: { iconOnly: true } };

export const Downloading: Story = {
	args: { phase: "downloading", percent: 42 },
};

export const Updated: Story = { args: { phase: "updated" } };

export const Failed: Story = {
	args: { phase: "error", error: "The download stopped" },
};
