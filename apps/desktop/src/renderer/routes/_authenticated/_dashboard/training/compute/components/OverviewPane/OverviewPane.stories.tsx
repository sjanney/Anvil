import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ContextType } from "react";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { LocalHostServiceContext } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { expect, fn } from "storybook/test";
import { NOW, RUNS } from "../../../fixtures";
import { processors } from "../../utils/processors";
import { runQueue } from "../../utils/runQueue";
import { OverviewPane } from "./OverviewPane";

const GIB = 1024 ** 3;
const HOST = {
	machineId: "story-machine",
	activeHostUrl: null,
} as NonNullable<ContextType<typeof LocalHostServiceContext>>;
const onThisMac = RUNS.map((run) => ({
	...run,
	spec: { ...run.spec, gpuIds: [] },
}));
const [running, queued] = onThisMac;
const machine = {
	processor: { name: "Apple M4 Pro", cores: 12 },
	memoryBytes: 24 * GIB,
	gpus: [],
};
const waits = (reason: "run" | "disk") =>
	new Map(
		queued
			? [[queued.id, { reason, neededBytes: 10 * GIB, freeBytes: 4 * GIB }]]
			: [],
	);

const meta = {
	component: OverviewPane,
	args: {
		processors: processors({
			...machine,
			appleGpu: { name: "Apple M4 Pro", utilization: 82, usedMiB: 9100 },
		}),
		runs: onThisMac,
		queue: runQueue(onThisMac, waits("run")),
		freeDiskBytes: 80 * GIB,
		minFreeDiskBytes: 10 * GIB,
		now: NOW,
		range: 10,
		onRangeChange: fn(),
		onOpen: fn(),
	},
	decorators: [
		(Story) => (
			<LocalHostServiceContext.Provider value={HOST}>
				<StoryRouter initialPath="/training/compute">
					<div className="flex h-[640px]">
						<Story />
					</div>
				</StoryRouter>
			</LocalHostServiceContext.Provider>
		),
	],
} satisfies Meta<typeof OverviewPane>;
export default meta;

type Story = StoryObj<typeof meta>;

export const AppleChip: Story = {
	play: async ({ canvas }) => {
		await expect(
			canvas.getByRole("heading", { name: `Training ${running?.spec.name}` }),
		).toBeVisible();
		await expect(
			canvas.getByText(`Starts after ${running?.spec.name}`),
		).toBeVisible();
	},
};

export const NoGpu: Story = {
	args: {
		processors: processors({ ...machine, appleGpu: null }),
		runs: [],
		queue: [],
	},
	play: async ({ canvas }) => {
		await expect(
			canvas.getByRole("heading", { name: "This machine can take a run" }),
		).toBeVisible();
		await expect(
			canvas.queryByRole("group", { name: "Time shown in the charts" }),
		).not.toBeInTheDocument();
	},
};

export const DiskLow: Story = {
	args: { freeDiskBytes: 4 * GIB },
	play: async ({ canvas }) => {
		await expect(
			canvas.getByRole("heading", { name: "Some runs wait for disk space" }),
		).toBeVisible();
		await expect(canvas.getByText(/A fine-tune starts with/)).toBeVisible();
	},
};

export const DiskFull: Story = {
	args: {
		freeDiskBytes: 1 * GIB,
		queue: runQueue(onThisMac, waits("disk")),
	},
	play: async ({ canvas }) => {
		await expect(
			canvas.getByRole("heading", { name: "New runs wait for disk space" }),
		).toBeVisible();
	},
};
