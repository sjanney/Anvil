import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { expect, within } from "storybook/test";
import { ExperimentList, type ExperimentRow } from "./ExperimentList";

const HOUR_MS = 60 * 60 * 1000;
const NOW = 1_760_000_000_000;

const row = (id: string, change: Partial<ExperimentRow>): ExperimentRow => ({
	id,
	projectId: "support",
	goal: "Lower the validation loss",
	metric: "eval_loss",
	direction: "min",
	target: 0.8,
	status: "active",
	conclusion: null,
	createdAt: NOW - 9 * HOUR_MS,
	...change,
});

const meta = {
	component: ExperimentList,
	args: {
		experiments: [
			row("stalled", {
				goal: "Find the best LoRA rank for support replies",
				stalledAt: NOW - 3 * HOUR_MS,
			}),
			row("active", { stalledAt: null }),
			row("achieved", {
				status: "achieved",
				conclusion: "Rank 16 met the target with every seed.",
			}),
		],
		projectNames: new Map([["support", "support-replies"]]),
		now: NOW,
	},
	decorators: [
		(Story) => (
			<StoryRouter>
				<div className="max-w-3xl p-4">
					<Story />
				</div>
			</StoryRouter>
		),
	],
} satisfies Meta<typeof ExperimentList>;

export default meta;

export const WithAStalledExperiment: StoryObj<typeof meta> = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(await canvas.findByText("Stalled")).toBeVisible();
		await expect(canvas.getByText("Active")).toBeVisible();
		await expect(
			canvas.getAllByText(/Nothing is running, and its agent has stopped/),
		).toHaveLength(1);
	},
};
