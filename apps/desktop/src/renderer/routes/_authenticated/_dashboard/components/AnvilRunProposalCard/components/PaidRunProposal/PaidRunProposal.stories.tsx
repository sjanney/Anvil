import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent } from "storybook/test";
import { PaidRunProposal } from "./PaidRunProposal";

const costs = {
	monthStart: 0,
	spentUsd: 8.63,
	reservedUsd: 0,
	limits: { maxUsdPerMonth: 20, maxUsdPerRun: 5 },
	charges: [],
};

const meta = {
	title: "Desktop/Anvil/Paid run proposal",
	component: PaidRunProposal,
	decorators: [
		(Story) => (
			<div className="max-w-xl p-4">
				<Story />
			</div>
		),
	],
	args: {
		name: "Support tickets · rank 64",
		projectName: "Support model",
		placeName: "Runpod, RTX 4090",
		usdPerHour: 0.69,
		maxMinutes: 120,
		command: { command: "python3", args: ["-u", "train.py", "--rank", "64"] },
		costs,
		isResolving: false,
		error: null,
		onApprove: fn(),
		onDecline: fn(),
	},
} satisfies Meta<typeof PaidRunProposal>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Asks: Story = {
	play: async ({ args, canvas }) => {
		await userEvent.click(
			canvas.getByRole("button", { name: "Approve, up to $1.61" }),
		);
		await expect(args.onApprove).toHaveBeenCalled();
	},
};

export const OverTheRunLimit: Story = {
	args: { placeName: "Runpod, H100", usdPerHour: 2.99 },
	play: async ({ args, canvas }) => {
		await expect(
			canvas.getByRole("button", { name: "Approve, up to $6.98" }),
		).toBeDisabled();
		await userEvent.click(canvas.getByRole("button", { name: "Decline" }));
		await expect(args.onDecline).toHaveBeenCalled();
	},
};

export const NoPrice: Story = {
	args: { usdPerHour: null },
	play: async ({ canvas }) => {
		await expect(
			canvas.getByRole("button", { name: "Approve" }),
		).toBeDisabled();
	},
};
