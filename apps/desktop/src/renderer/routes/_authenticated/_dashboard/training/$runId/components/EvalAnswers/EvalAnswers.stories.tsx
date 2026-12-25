import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";
import { EvalAnswers } from "./EvalAnswers";

const meta = {
	component: EvalAnswers,
	args: {
		answers: [
			{
				prompt: "A customer cannot sign in after changing their phone.",
				expected: "team: login",
				answer: "team: login",
				correct: true,
			},
			{
				prompt: "I sent the parcel back but the refund did not arrive.",
				expected: "team: returns",
				answer: "team: billing",
				correct: false,
			},
		],
	},
} satisfies Meta<typeof EvalAnswers>;

export default meta;
type Story = StoryObj<typeof meta>;

export const All: Story = {};

export const CutOff: Story = {
	args: {
		answers: [
			{
				prompt: "What is 12 × 12?",
				expected: "144",
				answer: "First, 12 × 10 is 120. Then 12 × 2 is",
				correct: false,
				cut: true,
			},
			{
				prompt: "What is 2 + 2?",
				expected: "4",
				answer: "4",
				correct: true,
				cut: false,
			},
		],
	},
	play: async ({ canvas }) => {
		await userEvent.click(canvas.getByRole("radio", { name: "Cut off (1)" }));
		await expect(
			canvas.getByText("The answer stopped at the length limit."),
		).toBeVisible();
		await expect(canvas.queryByText("What is 2 + 2?")).not.toBeInTheDocument();
	},
};

export const OnlyWrong: Story = {
	play: async ({ canvas }) => {
		await userEvent.click(canvas.getByRole("radio", { name: "Wrong (1)" }));
		await expect(canvas.getByText("Expected: team: returns")).toBeVisible();
		await expect(canvas.queryByText("team: login")).not.toBeInTheDocument();
	},
};

/** The mark for a correct answer takes the success color of the theme. */
export const FollowsTheTheme: Story = {
	play: async ({ canvas }) => {
		const mark = canvas.getByRole("img", { name: "✓" });
		const before = getComputedStyle(mark).color;
		document.documentElement.style.setProperty("--success", "#58a6ff");
		try {
			await expect(getComputedStyle(mark).color).not.toBe(before);
		} finally {
			document.documentElement.style.removeProperty("--success");
		}
	},
};
