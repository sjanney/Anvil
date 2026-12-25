import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent } from "storybook/test";
import { LimitsPane } from "./LimitsPane";

const meta = {
	component: LimitsPane,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="fixed inset-0 flex bg-background">
				<Story />
			</div>
		),
	],
	args: {
		value: {
			interpreter: "/usr/local/bin/python3",
			maxRunMinutes: 1440,
			stallMinutes: 30,
			minFreeDiskGiB: 10,
			keepLastCheckpoints: 0,
			keepAwake: true,
		},
		spending: { maxUsdPerMonth: 20, maxUsdPerRun: 5 },
		isSaving: false,
		error: null,
		onSave: fn(),
	},
} satisfies Meta<typeof LimitsPane>;
export default meta;

type Story = StoryObj<typeof meta>;

export const SavesASpendingLimit: Story = {
	play: async ({ args, canvas }) => {
		const run = await canvas.findByLabelText("Most to spend on one run (USD)");
		await userEvent.clear(run);
		await userEvent.type(run, "2");
		await userEvent.click(canvas.getByRole("button", { name: "Save" }));
		await expect(args.onSave).toHaveBeenCalledWith(args.value, {
			maxUsdPerMonth: 20,
			maxUsdPerRun: 2,
		});
	},
};

export const LetsTheMacSleep: Story = {
	play: async ({ args, canvas }) => {
		const save = canvas.getByRole("button", { name: "Save" });
		await expect(save).toBeDisabled();
		await userEvent.click(
			await canvas.findByRole("switch", {
				name: "Keep a Mac awake during runs",
			}),
		);
		await userEvent.click(save);
		await expect(args.onSave).toHaveBeenCalledWith(
			{ ...args.value, keepAwake: false },
			undefined,
		);
	},
};

export const PaidRunsOff: Story = {
	args: { spending: { maxUsdPerMonth: 0, maxUsdPerRun: 0 } },
};

export const HostWithoutPaidRuns: Story = {
	args: { spending: undefined },
	play: async ({ canvas }) => {
		await canvas.findByLabelText("Longest run (hours)");
		await expect(canvas.queryByText("Paid runs")).not.toBeInTheDocument();
	},
};
