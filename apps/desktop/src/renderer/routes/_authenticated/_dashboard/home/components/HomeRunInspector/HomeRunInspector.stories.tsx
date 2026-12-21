import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	COMPLETED_RECORD,
	FAILED_RECORD,
	NOW,
} from "renderer/routes/_authenticated/_dashboard/training/fixtures";
import { expect, fn, userEvent, within } from "storybook/test";
import { HomeRunInspector } from "./HomeRunInspector";

const meta = {
	component: HomeRunInspector,
	decorators: [
		(Story) => (
			<div className="@container">
				<Story />
			</div>
		),
	],
	args: {
		run: COMPLETED_RECORD,
		isLoading: false,
		now: NOW,
		onOpen: fn(),
		runs: [],
		onSelectRun: fn(),
		onCompare: fn(),
	},
} satisfies Meta<typeof HomeRunInspector>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Completed: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const log = canvas.getByText(/epoch 3\/3/);
		await expect(log).not.toBeVisible();
		await userEvent.click(canvas.getByText("Logs", { exact: true }));
		await expect(log).toBeVisible();
	},
};
export const Failed: Story = { args: { run: FAILED_RECORD } };
export const Loading: Story = { args: { run: null, isLoading: true } };
export const Unavailable: Story = { args: { run: null } };
