import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { STARTED_RUNS } from "../../../../fixtures";
import { StartedRunsView } from "./StartedRunsView";

const meta = {
	component: StartedRunsView,
	decorators: [
		(Story) => (
			<div className="max-w-3xl p-6">
				<Story />
			</div>
		),
	],
	args: {
		title: "Next runs",
		chrome: { source: '{ "card": "plan" }' },
		runs: STARTED_RUNS,
		hasNewCode: false,
		isCanceling: false,
		onCancel: fn(),
		onOpenRun: fn(),
		onCompare: fn(),
	},
} satisfies Meta<typeof StartedRunsView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const InProgress: Story = {};

export const CodeChanged: Story = { args: { hasNewCode: true } };
