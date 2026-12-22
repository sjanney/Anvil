import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor } from "storybook/test";
import { AnvilDisclosure } from "./AnvilDisclosure";

const meta = {
	component: AnvilDisclosure,
	args: {
		label: "Command",
		className: "p-6 text-sm",
		children: (
			<p className="pt-2 font-mono text-xs">python3 train.py --epochs 3</p>
		),
	},
} satisfies Meta<typeof AnvilDisclosure>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Closed: Story = {
	play: async ({ canvas }) => {
		const trigger = canvas.getByRole("button", { name: "Command" });
		await expect(trigger).toHaveAttribute("aria-expanded", "false");
		await expect(canvas.queryByText(/train\.py/)).not.toBeInTheDocument();
		await userEvent.click(trigger);
		await waitFor(() => expect(canvas.getByText(/train\.py/)).toBeVisible());
		await userEvent.click(trigger);
		await waitFor(() =>
			expect(canvas.queryByText(/train\.py/)).not.toBeInTheDocument(),
		);
	},
};

export const Open: Story = {
	args: { defaultOpen: true },
	play: async ({ canvas }) => {
		await expect(canvas.getByText(/train\.py/)).toBeVisible();
	},
};
