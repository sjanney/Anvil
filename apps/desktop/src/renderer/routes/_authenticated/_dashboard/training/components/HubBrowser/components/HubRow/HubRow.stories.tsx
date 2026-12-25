import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { HubRow } from "./HubRow";

const entry = {
	id: "Qwen/Qwen3-4B-Instruct-2507",
	downloads: 12_470_054,
	likes: 1250,
	task: "text-generation",
	gated: false,
	parameters: 4_022_468_096,
	license: "apache-2.0",
};

const meta = {
	component: HubRow,
	args: { kind: "models", entry, onDownload: fn(), onSelect: fn() },
	decorators: [
		(Story) => (
			<ul className="rounded-xl border border-border bg-card">
				<Story />
			</ul>
		),
	],
} satisfies Meta<typeof HubRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Model: Story = {
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("4B")).toBeVisible();
		await expect(canvas.getByText("8 GB")).toBeVisible();
		await expect(canvas.getByText("Apache 2.0")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "Select" }));
		await expect(args.onSelect).toHaveBeenCalled();
	},
};

export const NeedsApproval: Story = {
	args: {
		entry: { ...entry, id: "meta-llama/Llama-3.2-1B", gated: true },
		status: "access-required",
	},
};

export const Downloaded: Story = { args: { status: "downloaded" } };

export const Queued: Story = {
	args: { status: "queued" },
	play: async ({ canvas }) => {
		await expect(
			canvas.getByRole("button", { name: "Waiting" }),
		).toBeDisabled();
	},
};

export const NoConnection: Story = {
	args: { status: "offline" },
	play: async ({ canvas }) => {
		await expect(
			canvas.getByText(/Could not reach Hugging Face/),
		).toBeVisible();
		await expect(
			canvas.getByRole("button", { name: "Download" }),
		).toBeEnabled();
	},
};

export const UnknownSize: Story = {
	args: { entry: { ...entry, parameters: null, license: "other" } },
};

export const Dataset: Story = {
	args: {
		kind: "datasets",
		onDownload: undefined,
		entry: { ...entry, id: "roneneldan/TinyStories", task: null },
	},
};
