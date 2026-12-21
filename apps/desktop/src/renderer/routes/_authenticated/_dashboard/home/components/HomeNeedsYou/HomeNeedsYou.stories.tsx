import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent } from "storybook/test";
import { FAILED_RECORD, NOW, PROJECT_NAMES } from "../../../training/fixtures";
import { HomeNeedsYou } from "./HomeNeedsYou";

const meta = {
	component: HomeNeedsYou,
	args: {
		failures: [FAILED_RECORD],
		projectNames: PROJECT_NAMES,
		now: NOW,
		isAskingAgent: false,
		onFix: fn(),
		onOpenRun: fn(),
	},
} satisfies Meta<typeof HomeNeedsYou>;
export default meta;

type Story = StoryObj<typeof meta>;

export const FailedRun: Story = {
	play: async ({ canvas, args }) => {
		await userEvent.click(
			canvas.getByRole("button", { name: "Fix and rerun" }),
		);
		await expect(args.onFix).toHaveBeenCalledWith(FAILED_RECORD);
	},
};
