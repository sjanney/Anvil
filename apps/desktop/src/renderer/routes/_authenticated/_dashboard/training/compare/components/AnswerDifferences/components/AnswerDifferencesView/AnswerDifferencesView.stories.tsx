import { compareAnswers } from "@anvil/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";
import { AnswerDifferencesView } from "./AnswerDifferencesView";

const QUESTIONS = [
	["What is the capital of Peru?", "Lima", "Quito", "Lima"],
	["How many legs does a spider have?", "8", "Six legs.", "8"],
	["What is 12 × 12?", "144", "144", "124"],
	["Which planet is closest to the sun?", "Mercury", "Mercury", "Mercury"],
	["Who wrote Emma?", "Jane Austen", "", "Charlotte Brontë"],
] as const;

const answers = (model: 2 | 3) =>
	QUESTIONS.map((question) => ({
		prompt: question[0],
		expected: question[1],
		answer: question[model],
		correct: question[model] === question[1],
	}));

const meta = {
	component: AnswerDifferencesView,
	args: {
		comparison: compareAnswers(answers(2), answers(3)),
		firstName: "Questions on the base model",
		secondName: "Questions on support-lora",
	},
} satisfies Meta<typeof AnswerDifferencesView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FixedAndBroken: Story = {
	play: async ({ canvas }) => {
		await expect(canvas.getByText("Quito")).toBeVisible();
		await expect(canvas.queryByText("124")).not.toBeInTheDocument();
		await userEvent.click(
			canvas.getByRole("radio", { name: /base model\s*1$/ }),
		);
		await expect(canvas.getByText("124")).toBeVisible();
		await expect(canvas.queryByText("Quito")).not.toBeInTheDocument();
	},
};

export const SameAnswers: Story = {
	args: { comparison: compareAnswers(answers(3), answers(3)) },
};

export const DifferentExamples: Story = {
	args: { comparison: compareAnswers(answers(2), answers(3).slice(0, 3)) },
};
