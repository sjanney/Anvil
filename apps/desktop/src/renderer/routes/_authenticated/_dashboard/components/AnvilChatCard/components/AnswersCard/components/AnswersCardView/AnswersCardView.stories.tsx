import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { COMPARED_ANSWERS, RUN_IDS } from "../../../../fixtures";
import { AnswersCardView } from "./AnswersCardView";

const onQuote = fn();

const meta = {
	component: AnswersCardView,
	decorators: [
		(Story) => (
			<div className="max-w-3xl p-6">
				<Story />
			</div>
		),
	],
	args: {
		title: "Changed answers",
		chrome: { source: '{ "card": "answers" }', onQuote },
		runId: RUN_IDS.rank16,
		beforeName: "Base model",
		afterName: "LoRA rank 16",
		answers: COMPARED_ANSWERS,
		onOpenRun: fn(),
		onFindExamples: fn(),
	},
} satisfies Meta<typeof AnswersCardView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WorseAnswerOpen: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole("button", { name: /refund/ }));
		await userEvent.click(canvas.getByRole("checkbox", { name: /refund/ }));
		await userEvent.click(
			canvas.getByRole("button", { name: "Ask about 1 selected" }),
		);
		await expect(onQuote.mock.lastCall?.[0]).toContain("- worse:");
	},
};

export const NothingWorse: Story = {
	args: { answers: COMPARED_ANSWERS.slice(1), initialFilter: "worse" },
};
