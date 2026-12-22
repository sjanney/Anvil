import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { SEED_GROUPS } from "../../../../fixtures";
import { SeedsCardView } from "./SeedsCardView";

const meta = {
	component: SeedsCardView,
	decorators: [
		(Story) => (
			<div className="max-w-3xl p-6">
				<Story />
			</div>
		),
	],
	args: {
		chrome: { source: '{ "card": "seeds" }', onQuote: fn() },
		metric: "validation_loss",
		direction: "min",
		groups: SEED_GROUPS,
		onOpenRun: fn(),
	},
} satisfies Meta<typeof SeedsCardView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OverlapThenClearWin: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText(/^Unproven\. The results/)).toBeVisible();
		await userEvent.click(canvas.getByRole("radio", { name: "LoRA rank 8" }));
		await expect(canvas.getByText(/^Better\./)).toBeVisible();
	},
};

export const OneSeedEach: Story = {
	args: {
		groups: SEED_GROUPS.slice(0, 2).map(({ name, candidate, values }) => ({
			name,
			candidate: { ...candidate, seeds: 1, worst: candidate.best },
			values: values.slice(0, 1),
		})),
	},
};
