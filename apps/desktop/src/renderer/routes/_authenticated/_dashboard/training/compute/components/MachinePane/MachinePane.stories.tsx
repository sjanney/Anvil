import type { Meta, StoryObj } from "@storybook/react-vite";
import { createRootRoute } from "@tanstack/react-router";
import { type ComponentProps, useState } from "react";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { expect, fn, userEvent } from "storybook/test";
import { MachinePane } from "./MachinePane";

const NOW = Date.UTC(2026, 11, 22, 12);
const MINUTE = 60_000;

const machine: ComponentProps<typeof MachinePane>["machine"] = {
	id: "0b8f6a52-1f0d-4d3c-9a57-6b0a2f0e8c11",
	name: "lab-box",
	target: "shop@lab-box",
	interpreter: "/home/shop/venv/bin/python",
	createdAt: NOW - 3 * 24 * 60 * MINUTE,
	lastCheck: {
		checkedAt: NOW - 4 * MINUTE,
		reachable: true,
		problem: null,
		platform: "Linux x86_64",
		python: "Python 3.12.8",
		gpus: [
			{
				index: 0,
				name: "NVIDIA GeForce RTX 4090",
				memoryMiB: 24564,
				usedMiB: 17408,
				utilization: 91,
				temperatureC: 67,
				powerW: 388,
				powerLimitW: 450,
			},
		],
		memoryBytes: 64 * 1024 ** 3,
		freeDiskBytes: 410_000_000_000,
	},
};

const run = {
	id: "tagger",
	projectId: "support",
	spec: {
		version: 1 as const,
		name: "Contract tagger",
		command: "python3",
		args: [],
		gpuIds: [],
		seed: 1,
	},
	status: "running" as const,
	createdAt: NOW - 31 * MINUTE,
	startedAt: NOW - 31 * MINUTE,
	finishedAt: null,
	exitCode: null,
	place: { kind: "ssh" as const, machineId: machine.id },
};

function Framed(props: ComponentProps<typeof MachinePane>) {
	const [route] = useState(() =>
		createRootRoute({ component: () => <MachinePane {...props} /> }),
	);
	return (
		<div className="fixed inset-0 flex bg-background">
			<StoryRouter routeTree={route} initialPath="/" />
		</div>
	);
}

const meta = {
	component: MachinePane,
	render: (args) => <Framed {...args} />,
	parameters: { layout: "fullscreen" },
	args: {
		machine,
		processors: [],
		runs: [],
		queue: [],
		now: NOW,
		isChecking: false,
		isRemoving: false,
		error: null,
		onCheck: fn(),
		onRemove: fn(),
	},
} satisfies Meta<typeof MachinePane>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Ready: Story = {
	play: async ({ args, canvas }) => {
		await userEvent.click(
			await canvas.findByRole("button", { name: "Check again" }),
		);
		await expect(args.onCheck).toHaveBeenCalled();
		await userEvent.click(
			canvas.getByRole("button", { name: "Remove machine" }),
		);
		await expect(args.onRemove).toHaveBeenCalled();
	},
};

export const Training: Story = { args: { runs: [run] } };

export const LostContact: Story = {
	args: { runs: [{ ...run, contactLostAt: NOW - 14 * MINUTE }] },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("heading", {
				name: "Lost contact with lab-box",
			}),
		).toBeVisible();
	},
};

export const NoAnswer: Story = {
	args: {
		machine: {
			...machine,
			lastCheck: {
				checkedAt: NOW - MINUTE,
				reachable: false,
				problem: "ssh: connect to host lab-box port 22: Connection timed out",
				platform: null,
				python: null,
				gpus: [],
				memoryBytes: null,
				freeDiskBytes: null,
			},
		},
		error: null,
	},
};

export const NotChecked: Story = {
	args: { machine: { ...machine, lastCheck: null } },
};
