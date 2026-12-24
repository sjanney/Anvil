import type { RunMetricSample } from "@anvil/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import type { TrainingRunRow } from "renderer/routes/_authenticated/_dashboard/training/types";
import { expect } from "storybook/test";
import { RecentRunRows } from "./RecentRunRows";

const CREATED_AT = 1_790_000_000_000;

function run(
	id: string,
	name: string,
	rest: Partial<TrainingRunRow>,
): TrainingRunRow {
	return {
		id,
		projectId: "project",
		spec: { name, command: "python3", args: ["train.py"], environment: {} },
		status: "succeeded",
		createdAt: CREATED_AT,
		startedAt: CREATED_AT,
		finishedAt: CREATED_AT + 60_000,
		exitCode: 0,
		...rest,
	} as TrainingRunRow;
}

const falling: RunMetricSample[] = [3.1, 2.4, 1.9, 1.7, 1.6, 1.52].map(
	(loss, index) => ({ step: index * 10, values: { loss } }) as RunMetricSample,
);

const meta = {
	component: RecentRunRows,
	args: {
		runs: [
			run("a", "support-tone-lora", {
				status: "running",
				finishedAt: null,
				exitCode: null,
			}),
			run("b", "tiny-shakespeare", { metrics: { validation_loss: 1.52 } }),
			run("c", "housing-linear-regression-with-a-very-long-name", {
				metrics: { accuracy: 0.914 },
			}),
			run("d", "support-tone-dpo", { status: "failed", exitCode: 1 }),
		],
		curves: new Map([
			["a", falling.slice(0, 4)],
			["b", falling],
			["d", falling.slice(0, 3)],
		]),
	},
	decorators: [
		(Story) => (
			<StoryRouter>
				<div className="w-88 p-6">
					<Story />
				</div>
			</StoryRouter>
		),
	],
} satisfies Meta<typeof RecentRunRows>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EachState: Story = {
	play: async ({ canvas }) => {
		const failed = await canvas.findByRole("link", {
			name: /support-tone-dpo/,
		});
		await expect(failed).toHaveTextContent("Failed");
		await expect(
			canvas.getByRole("link", { name: /tiny-shakespeare/ }),
		).toHaveTextContent("1.52");
	},
};
