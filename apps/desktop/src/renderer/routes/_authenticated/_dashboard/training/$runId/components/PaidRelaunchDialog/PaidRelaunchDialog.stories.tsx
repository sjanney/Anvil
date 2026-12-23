import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { PaidRelaunchDialog } from "./PaidRelaunchDialog";

const costs = {
	monthStart: 0,
	spentUsd: 8.63,
	reservedUsd: 0,
	limits: { maxUsdPerMonth: 20, maxUsdPerRun: 5 },
	charges: [],
};

const meta = {
	title: "Desktop/Anvil/Paid relaunch dialog",
	component: PaidRelaunchDialog,
	args: {
		runName: "Support tickets · rank 32",
		placeName: "Runpod, RTX 4090",
		usdPerHour: 0.69,
		maxMinutes: 120,
		costs,
		isLoading: false,
		onStart: fn(),
		onClose: fn(),
	},
} satisfies Meta<typeof PaidRelaunchDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

const dialog = () => within(within(document.body).getByRole("dialog"));

export const Asks: Story = {
	play: async ({ args }) => {
		await expect(args.onStart).not.toHaveBeenCalled();
		await userEvent.click(
			dialog().getByRole("button", { name: "Start, up to $1.61" }),
		);
		await expect(args.onStart).toHaveBeenCalled();
	},
};

export const OverTheRunLimit: Story = {
	args: { usdPerHour: 2.99, placeName: "Runpod, H100" },
	play: async () => {
		await expect(
			dialog().getByRole("button", { name: "Start, up to $6.98" }),
		).toBeDisabled();
		await expect(dialog().getByRole("alert")).toHaveTextContent(
			"over your limit for one run",
		);
	},
};

export const NoPrice: Story = {
	args: { usdPerHour: null },
	play: async () => {
		await expect(
			dialog().getByRole("button", { name: "Start run" }),
		).toBeDisabled();
	},
};

export const Loading: Story = {
	args: { usdPerHour: null, costs: undefined, isLoading: true },
	play: async () => {
		await expect(dialog().queryByRole("alert")).not.toBeInTheDocument();
	},
};
