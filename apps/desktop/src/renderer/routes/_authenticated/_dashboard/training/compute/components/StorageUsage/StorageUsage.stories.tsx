import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { expect, fn, userEvent } from "storybook/test";
import { StorageUsage } from "./StorageUsage";

const runs = Array.from({ length: 7 }, (_, index) => ({
	id: `run-${index}`,
	name: `LoRA rank ${2 ** (index + 1)}`,
	seed: index,
	bytes: 900_000_000 - index * 120_000_000,
}));

const meta = {
	component: StorageUsage,
	args: {
		storage: { runsBytes: 3_780_000_000, modelsBytes: 9_400_000_000, runs },
		activeRunIds: new Set(["run-1"]),
		isDeleting: false,
		onDelete: fn(),
	},
	decorators: [
		(Story) => (
			<StoryRouter initialPath="/training/compute">
				<div className="max-w-xl">
					<Story />
				</div>
			</StoryRouter>
		),
	],
} satisfies Meta<typeof StorageUsage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LargestRuns: Story = {
	play: async ({ canvas }) => {
		await expect(
			canvas.getByRole("button", { name: "Delete LoRA rank 4" }),
		).toBeDisabled();
		await userEvent.click(canvas.getByRole("button", { name: "Show all" }));
		await expect(canvas.getByText("LoRA rank 128")).toBeVisible();
	},
};

export const Empty: Story = {
	args: { storage: { runsBytes: 0, modelsBytes: 0, runs: [] } },
};
