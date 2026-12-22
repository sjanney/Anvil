import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@superset/ui/button";
import { AnvilRunWait } from "./AnvilRunWait";

const meta = {
	component: AnvilRunWait,
	args: { wait: undefined },
	decorators: [
		(Story) => (
			<p className="max-w-md text-muted-foreground text-sm">
				<Story />
			</p>
		),
	],
} satisfies Meta<typeof AnvilRunWait>;
export default meta;

type Story = StoryObj<typeof meta>;

export const LowDisk: Story = {
	args: {
		wait: { reason: "disk", neededBytes: 10 * 1024 ** 3, freeBytes: 5.4e9 },
		action: (
			<Button size="xs" variant="outline">
				Change limit
			</Button>
		),
	},
};

export const WaitingForGpu: Story = {
	args: { wait: { reason: "gpu", neededBytes: null, freeBytes: 5.4e9 } },
};

export const WaitingForRun: Story = {
	args: {
		wait: { reason: "run", neededBytes: null, freeBytes: 5.4e9 },
		waitingFor: "TinyStories 15M from scratch",
	},
};
