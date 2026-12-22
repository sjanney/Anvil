import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { ModelProviders } from "./ModelProviders";

const meta = {
	component: ModelProviders,
	args: { onSelect: fn() },
	decorators: [
		(Story) => (
			<div className="@container">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof ModelProviders>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Links: Story = {
	play: async ({ canvasElement, args }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: /Google/ }),
		);
		await expect(args.onSelect).toHaveBeenCalledWith("google");
	},
};

export const Filtering: Story = {
	args: { selected: "Qwen" },
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByRole("button", { name: /Alibaba/ }),
		).toHaveAttribute("aria-pressed", "true");
	},
};
