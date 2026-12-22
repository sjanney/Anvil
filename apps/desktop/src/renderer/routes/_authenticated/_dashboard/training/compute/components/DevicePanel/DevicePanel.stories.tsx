import type { TrainingCompute } from "@anvil/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { DevicePanel } from "./DevicePanel";

const MAC: TrainingCompute = {
	python: "Python 3.12.8",
	processor: { name: "Apple M4 Pro", cores: 12 },
	appleGpu: { name: "Apple M4 Pro" },
	memoryBytes: 24 * 1024 ** 3,
	gpus: [],
	freeDiskBytes: 182_000_000_000,
};

const meta = {
	component: DevicePanel,
	args: { compute: MAC },
	decorators: [
		(Story) => (
			<div className="max-w-xl">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof DevicePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AppleChip: Story = {
	play: async ({ canvas }) => {
		await expect(canvas.getByText(/shares the main memory/)).toBeVisible();
	},
};

export const NvidiaGpus: Story = {
	args: {
		compute: {
			...MAC,
			processor: { name: "AMD Ryzen 9 7950X", cores: 32 },
			appleGpu: null,
			gpus: [
				{
					id: 0,
					name: "NVIDIA RTX 4090",
					memoryMiB: 24564,
					usedMiB: 10854,
					utilization: 34,
				},
				{
					id: 1,
					name: "NVIDIA RTX 4090",
					memoryMiB: 24564,
					usedMiB: null,
					utilization: null,
				},
			],
		},
	},
};

export const ProcessorOnly: Story = {
	args: { compute: { ...MAC, python: null, appleGpu: null } },
};
