import type { Meta, StoryObj } from "@storybook/react-vite";
import { LuFlaskConical } from "react-icons/lu";
import { expect, fn, within } from "storybook/test";
import { RailButton } from "./RailButton";

const meta = {
	title: "Desktop/Dashboard/RailButton",
	component: RailButton,
	args: {
		label: "Training runs",
		icon: LuFlaskConical,
		onClick: fn(),
	},
	decorators: [
		(Story) => (
			<div className="w-64 p-2">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof RailButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Compact: Story = {};

export const Expanded: Story = {
	args: { expanded: true },
};

export const ExpandedCurrentPage: Story = {
	args: { expanded: true, isActive: true },
	play: async ({ canvasElement }) => {
		const button = within(canvasElement).getByRole("button", {
			name: "Training runs",
		});
		await expect(button).toHaveTextContent("Training runs");
		await expect(button).toHaveAttribute("aria-current", "page");
	},
};
