import type { Meta, StoryObj } from "@storybook/react-vite";
import type { TestModel } from "../../../hooks/useTestModels";
import { PlaygroundResults } from "./PlaygroundResults";

const CHECKPOINT: TestModel = {
	key: "run/step-200",
	name: "Qwen3-0.6B · tickets",
	kind: "checkpoint",
	checkpoint: "step-200",
	updatedAt: 0,
	baseModel: "Qwen/Qwen3-0.6B",
	input: { checkpointRunId: "run", checkpoint: "step-200" },
};
const BASE: TestModel = {
	key: "Qwen/Qwen3-0.6B",
	name: "Qwen/Qwen3-0.6B",
	kind: "model",
	checkpoint: null,
	updatedAt: null,
	baseModel: null,
	input: { model: "Qwen/Qwen3-0.6B" },
};

const meta = {
	component: PlaygroundResults,
	args: {
		prompt: "Triage this ticket: I was charged two times for December.",
		results: [
			{ model: CHECKPOINT, text: "team: billing\npriority: medium" },
			{
				model: BASE,
				text: "I am sorry to hear that. Please contact your bank to dispute the charge.",
			},
		],
		pending: null,
	},
	decorators: [
		(Story) => (
			<div className="@container max-w-4xl">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof PlaygroundResults>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SideBySide: Story = {};

export const Answering: Story = {
	args: {
		results: [{ model: CHECKPOINT, text: "team: billing" }],
		pending: BASE,
	},
};

export const Writing: Story = {
	args: {
		results: [{ model: CHECKPOINT, text: "team: billing" }],
		pending: BASE,
		live: "This message is about a payment that",
	},
};

export const TooLong: Story = {
	args: {
		results: [
			{ model: CHECKPOINT, text: "team: billing", leftOut: 2 },
			{ model: BASE, text: "Billing.", leftOut: 0 },
		],
	},
};

export const Failed: Story = {
	args: {
		results: [
			{
				model: BASE,
				error: "ModuleNotFoundError: No module named 'transformers'",
			},
		],
	},
};
