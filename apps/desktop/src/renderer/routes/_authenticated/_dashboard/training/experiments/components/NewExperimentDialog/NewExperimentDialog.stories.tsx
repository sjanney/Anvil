import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor } from "storybook/test";
import { NewExperimentDialog } from "./NewExperimentDialog";

const meta = {
	component: NewExperimentDialog,
	args: {
		open: true,
		onOpenChange: fn(),
		projects: [{ id: "project", name: "Demo" }],
		isStarting: false,
		error: null,
		onStart: fn(),
	},
} satisfies Meta<typeof NewExperimentDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const ScoredWithATestSet: Story = {
	args: { testSets: ["math", "short answers"] },
	play: async ({ args }) => {
		await userEvent.type(await screen.findByLabelText("Goal"), "Better sums");
		await userEvent.click(screen.getByLabelText("Score runs with"));
		await userEvent.click(
			await screen.findByRole("option", { name: "Test set: math" }),
		);
		await waitFor(() =>
			expect(screen.queryByLabelText("Metric")).not.toBeInTheDocument(),
		);
		await userEvent.click(
			screen.getByRole("button", { name: "Start with an agent" }),
		);
		await expect(args.onStart).toHaveBeenCalledWith("project", {
			goal: "Better sums",
			testSet: "math",
			maxRuns: 10,
			maxMinutes: 120,
		});
	},
};
