import type { Meta, StoryObj } from "@storybook/react-vite";
import { createRootRoute } from "@tanstack/react-router";
import { type ComponentProps, useState } from "react";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { expect, fn, userEvent, waitFor } from "storybook/test";
import { COSTS, NOW } from "../CostsPane/fixtures";
import { ProviderPane } from "./ProviderPane";

function Framed(props: ComponentProps<typeof ProviderPane>) {
	const [route] = useState(() =>
		createRootRoute({ component: () => <ProviderPane {...props} /> }),
	);
	return (
		<div className="fixed inset-0 flex bg-background">
			<StoryRouter routeTree={route} initialPath="/" />
		</div>
	);
}

const meta = {
	component: ProviderPane,
	render: (args) => <Framed {...args} />,
	parameters: { layout: "fullscreen" },
	args: {
		status: {
			provider: "runpod",
			supported: true,
			connected: true,
			problem: null,
		},
		gpus: [
			{
				gpuType: "NVIDIA GeForce RTX 4090",
				name: "RTX 4090",
				memoryGiB: 24,
				usdPerHour: 0.69,
				available: true,
			},
			{
				gpuType: "NVIDIA H100 80GB HBM3",
				name: "H100",
				memoryGiB: 80,
				usdPerHour: 2.99,
				available: false,
			},
		],
		gpuError: null,
		costs: COSTS,
		runs: [
			{
				id: "22-Support tickets · rank 16",
				projectId: "support",
				spec: {
					version: 1,
					name: "Support tickets · rank 16",
					command: "python3",
					args: [],
					gpuIds: [],
				},
				status: "running",
				createdAt: NOW - 14 * 60_000,
				startedAt: NOW - 14 * 60_000,
				finishedAt: null,
				exitCode: null,
				place: {
					kind: "provider",
					provider: "runpod",
					gpuType: "NVIDIA GeForce RTX 4090",
				},
			},
		],
		now: NOW,
		isDisconnecting: false,
		error: null,
		onConnect: fn(async (_apiKey: string): Promise<void> => {}),
		onDisconnect: fn(),
		onSeeCosts: fn(),
		onChangeLimits: fn(),
	},
} satisfies Meta<typeof ProviderPane>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Connected: Story = {};

export const ConnectClearsTheKey: Story = {
	args: {
		status: {
			provider: "runpod",
			supported: true,
			connected: false,
			problem: null,
		},
		runs: [],
		onConnect: fn(async (key: string) => {
			throw new Error(`Runpod refused the key ${key}`);
		}),
	},
	play: async ({ args, canvas }) => {
		const field = await canvas.findByLabelText("API key");
		await expect(field).toHaveAttribute("type", "password");
		await userEvent.type(field, "rpa_story{Enter}");
		await expect(args.onConnect).toHaveBeenCalledWith("rpa_story");
		await expect(field).toHaveValue("");
		await waitFor(() =>
			expect(canvas.getByRole("alert")).not.toHaveTextContent("rpa_story"),
		);
	},
};

export const ConnectBaseten: Story = {
	args: {
		status: {
			provider: "baseten",
			supported: true,
			connected: false,
			problem: null,
		},
		runs: [],
	},
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("link", { name: "Create an API key on Baseten" }),
		).toHaveAttribute("href", "https://app.baseten.co/settings/api_keys");
		await canvas.findByText(/must turn on Training Jobs and SSH access/);
	},
};

export const NotAvailableYet: Story = {
	args: {
		status: {
			provider: "baseten",
			supported: false,
			connected: false,
			problem: null,
		},
		runs: [],
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("heading", {
			name: "Baseten is not available yet",
		});
		await expect(canvas.queryByRole("button")).not.toBeInTheDocument();
		await expect(canvas.queryByLabelText("API key")).not.toBeInTheDocument();
	},
};
