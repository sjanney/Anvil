import type { MachineCheck } from "@anvil/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { AddMachineDialog } from "./AddMachineDialog";

const READY: MachineCheck = {
	checkedAt: 0,
	reachable: true,
	problem: null,
	platform: "Linux x86_64",
	python: "Python 3.12.8",
	gpus: [
		{
			index: 0,
			name: "NVIDIA GeForce RTX 4090",
			memoryMiB: 24564,
			usedMiB: 512,
			utilization: 2,
			temperatureC: 41,
			powerW: 60,
			powerLimitW: 450,
		},
	],
	memoryBytes: 64 * 1024 ** 3,
	freeDiskBytes: 410_000_000_000,
};

const meta = {
	component: AddMachineDialog,
	args: {
		open: true,
		onOpenChange: fn(),
		onCheck: fn(async () => READY),
		onAdd: fn(async () => {}),
	},
} satisfies Meta<typeof AddMachineDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

async function check(target: string) {
	const body = within(document.body);
	await userEvent.type(
		await body.findByRole("textbox", { name: "SSH target" }),
		target,
	);
	await userEvent.click(body.getByRole("button", { name: "Check" }));
	return body;
}

export const Empty: Story = {};

export const AddsAfterACheck: Story = {
	play: async ({ args }) => {
		const body = await check("shop@lab-box");
		await expect(await body.findByText("Ready for runs")).toBeVisible();
		await expect(args.onAdd).not.toHaveBeenCalled();
		await userEvent.click(body.getByRole("button", { name: "Add machine" }));
		await expect(args.onAdd).toHaveBeenCalledWith(
			{ name: "lab-box", target: "shop@lab-box", interpreter: "python3" },
			expect.anything(),
		);
	},
};

export const ChangedAfterACheck: Story = {
	play: async () => {
		const body = await check("shop@lab-box");
		await body.findByText("Ready for runs");
		await userEvent.type(
			body.getByRole("textbox", { name: "SSH target" }),
			"2",
		);
		await expect(body.queryByText("Ready for runs")).not.toBeInTheDocument();
		await expect(body.getByRole("button", { name: "Check" })).toBeEnabled();
	},
};

export const CannotReach: Story = {
	args: {
		onCheck: fn(async () => ({
			...READY,
			reachable: false,
			problem: "Host key verification failed.",
			platform: null,
			python: null,
			gpus: [],
			memoryBytes: null,
			freeDiskBytes: null,
		})),
	},
	play: async () => {
		const body = await check("shop@old-server");
		await expect(
			await body.findByText("Anvil could not reach this machine"),
		).toBeVisible();
		await expect(body.getByRole("button", { name: "Check" })).toBeVisible();
	},
};

export const TargetWithAnOption: Story = {
	play: async () => {
		const body = within(document.body);
		await userEvent.type(
			await body.findByRole("textbox", { name: "SSH target" }),
			"-oProxyCommand=x",
		);
		await expect(await body.findByRole("alert")).toBeVisible();
		await expect(body.getByRole("button", { name: "Check" })).toBeDisabled();
	},
};
