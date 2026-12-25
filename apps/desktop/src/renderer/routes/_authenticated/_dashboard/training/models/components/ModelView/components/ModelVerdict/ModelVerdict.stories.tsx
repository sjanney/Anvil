import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { ModelVerdict } from "./ModelVerdict";

const meta = {
	component: ModelVerdict,
	args: {
		weightBytes: 1.5e9,
		fit: null,
		memory: null,
		isTextModel: true,
		isGated: false,
		freeDiskBytes: 400e9,
	},
} satisfies Meta<typeof ModelVerdict>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NotHere: Story = {};

export const Downloading: Story = {
	args: {
		status: "downloading",
		progress: { savedBytes: 600e6, totalBytes: 1.5e9 },
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText(/600 MB of 1.5 GB/)).toBeVisible();
	},
};

export const Waiting: Story = { args: { status: "queued" } };

export const DiskFull: Story = {
	args: { status: "disk-full" },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("alert")).toHaveTextContent(
			"The disk is full.",
		);
	},
};
