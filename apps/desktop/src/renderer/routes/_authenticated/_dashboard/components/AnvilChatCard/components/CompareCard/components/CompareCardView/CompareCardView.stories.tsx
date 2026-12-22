import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { CARD_RUNS } from "../../../../fixtures";
import { CompareCardView } from "./CompareCardView";

const onQuote = fn();

const meta = {
	component: CompareCardView,
	decorators: [
		(Story) => (
			<div className="max-w-3xl p-6">
				<Story />
			</div>
		),
	],
	args: {
		card: {
			card: "compare",
			title: "Three LoRA ranks",
			runs: CARD_RUNS.map(({ id }) => id),
			metric: "validation_loss",
			from_step: 600,
			mark: { step: 850, label: "Rank 32 is lowest" },
		},
		chrome: { source: '{ "card": "compare" }', onQuote, onPin: fn() },
		runs: CARD_RUNS,
		onOpen: fn(),
	},
} satisfies Meta<typeof CompareCardView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const MarkedStep: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole("button", { name: /LoRA rank 8/ }));
		await userEvent.click(
			canvas.getByRole("button", { name: "Ask about step 850" }),
		);
		const quote = onQuote.mock.lastCall?.[0] as string;
		await expect(quote).toContain("validation_loss near step 850");
		await expect(quote).not.toContain("LoRA rank 8 ");
		await expect(quote).toContain("LoRA rank 32");
	},
};

export const AsTable: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			canvas.getByRole("button", { name: "Show as table" }),
		);
		await expect(canvas.getAllByRole("row").length).toBeGreaterThan(5);
	},
};

export const NoProgress: Story = {
	args: {
		runs: CARD_RUNS.map((run) => ({ ...run, progress: { samples: [] } })),
	},
};

export const Narrow: Story = {
	decorators: [
		(Story) => (
			<div className="w-80 overflow-hidden">
				<Story />
			</div>
		),
	],
};
