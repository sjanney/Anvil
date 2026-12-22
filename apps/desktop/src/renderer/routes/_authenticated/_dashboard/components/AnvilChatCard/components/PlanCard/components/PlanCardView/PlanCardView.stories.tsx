import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { CARD_RUNS } from "../../../../fixtures";
import { PlanCardView } from "./PlanCardView";

const onStart = fn();

const meta = {
	component: PlanCardView,
	decorators: [
		(Story) => (
			<div className="max-w-3xl p-6">
				<Story />
			</div>
		),
	],
	args: {
		card: {
			card: "plan",
			runs: CARD_RUNS.slice(0, 2).map(({ id }) => id),
			seeds: 3,
			args: { "--steps": "1200" },
		},
		title: "Next runs",
		chrome: { source: '{ "card": "plan" }' },
		bases: CARD_RUNS.slice(0, 2),
		history: CARD_RUNS,
		gpuCount: 2,
		isStarting: false,
		onStart,
	},
} satisfies Meta<typeof PlanCardView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Suggested: Story = {};

export const Changed: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			canvas.getByRole("checkbox", { name: "LoRA rank 32" }),
		);
		const steps = canvas.getByRole("textbox", { name: "--steps" });
		await userEvent.clear(steps);
		await expect(canvas.getByRole("button", { name: /Start/ })).toBeDisabled();
		await userEvent.type(steps, "600");
		await userEvent.click(canvas.getByRole("button", { name: "Start 3 runs" }));
		await expect(onStart.mock.lastCall?.[0]).toMatchObject([
			{ seed: 1, name: "LoRA rank 16 (steps 600)" },
			{ seed: 2 },
			{ seed: 3 },
		]);
	},
};
