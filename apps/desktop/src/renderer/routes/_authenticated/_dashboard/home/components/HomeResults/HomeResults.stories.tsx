import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent } from "storybook/test";
import {
	COMPLETED_RECORD,
	LORA_RANK_16_RECORD,
	LORA_RANK_32_RECORD,
	NOW,
	PROJECT_NAMES,
} from "../../../training/fixtures";
import { HomeResults } from "./HomeResults";

const meta = {
	component: HomeResults,
	args: {
		runs: [LORA_RANK_32_RECORD, LORA_RANK_16_RECORD, COMPLETED_RECORD].map(
			(run) => ({ ...run, metrics: run.artifacts.metrics }),
		),
		projectNames: PROJECT_NAMES,
		now: NOW,
		onOpenRun: fn(),
		onOpenAll: fn(),
	},
} satisfies Meta<typeof HomeResults>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Finished: Story = {
	play: async ({ canvas, args }) => {
		await expect(canvas.getByText("1.121")).toBeVisible();
		await expect(
			canvas.getByText("0.064 better than the previous best"),
		).toBeVisible();
		await userEvent.click(
			canvas.getByRole("button", { name: /TinyStories 15M from scratch/ }),
		);
		await expect(args.onOpenRun).toHaveBeenCalledWith(COMPLETED_RECORD.id);
	},
};
