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
