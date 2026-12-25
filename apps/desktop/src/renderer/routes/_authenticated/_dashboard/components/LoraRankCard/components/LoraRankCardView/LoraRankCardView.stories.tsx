import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent } from "storybook/test";
import { LoraRankCardView } from "./LoraRankCardView";

const meta = {
	component: LoraRankCardView,
	decorators: [
		(Story, { parameters }) => (
			<div className="p-6" style={{ width: parameters.paneWidth ?? 560 }}>
				<Story />
			</div>
		),
	],
	args: {
		model: "org/small-model",
		shape: { parameters: 600_000_000, width: 630_000 },
		suggestedRank: 16,
		onPrompt: fn(),
	},
} satisfies Meta<typeof LoraRankCardView>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Suggested: Story = {
	play: async ({ canvas, args }) => {
		await expect(canvas.getByRole("radio", { name: "16" })).toBeChecked();
		await expect(canvas.getByText("10.1M")).toBeVisible();
		await userEvent.click(canvas.getByRole("radio", { name: "8" }));
		await expect(canvas.getByText("5.04M")).toBeVisible();
		await userEvent.click(
			canvas.getByRole("button", { name: "Ask about this" }),
		);
		await expect(args.onPrompt).toHaveBeenLastCalledWith(
			"About LoRA rank 8 for org/small-model (5040000 values to train, 0.84% of the model's own, adapter of 20 MB): ",
		);
	},
};

export const ChosenWithTheKeyboard: Story = {
	play: async ({ canvas, args }) => {
		await userEvent.click(canvas.getByRole("radio", { name: "16" }));
		await userEvent.keyboard("{ArrowRight} ");
		await userEvent.click(canvas.getByRole("button", { name: "Use rank 32" }));
		await expect(args.onPrompt).toHaveBeenLastCalledWith(
			"Use LoRA rank 32 for org/small-model.",
		);
		const folded = canvas.getByRole("button", { name: /^Use rank 32/ });
		await expect(folded).toHaveAttribute("aria-expanded", "false");
		await userEvent.click(folded);
		await expect(canvas.getByRole("radio", { name: "32" })).toBeChecked();
	},
};

export const Narrow: Story = { parameters: { paneWidth: 300 } };

export const WithoutAChat: Story = {
	args: { onPrompt: undefined, suggestedRank: 24 },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("radio", { name: "24" })).toBeChecked();
		await expect(canvas.queryByRole("button")).not.toBeInTheDocument();
	},
};
