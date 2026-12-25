import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { ExampleEditor } from "./ExampleEditor";

const examples = [
	{ prompt: "What is the capital of France?", expected: "Paris" },
	{ prompt: "How many legs does a spider have?", expected: "8" },
	{ prompt: "Which planet is closest to the sun?", expected: "Mercury" },
];

const meta = {
	component: ExampleEditor,
	args: {
		rows: ["first"],
		onRowsChange: fn(),
		onLoad: fn(),
		onEdit: fn(),
		loaded: { fileName: "trivia.jsonl", examples },
	},
	decorators: [
		(Story) => (
			<div className="@container w-[36rem] p-6">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof ExampleEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EveryRowUsed: Story = {
	args: {
		loaded: {
			fileName: "trivia.jsonl",
			examples,
			unused: { overLimit: 0, tooLong: 0, incomplete: 0 },
		},
	},
	play: async ({ canvas }) => {
		await expect(canvas.queryByText(/Not used/)).toBeNull();
	},
};

export const SomeRowsNotUsed: Story = {
	args: {
		loaded: {
			fileName: "trivia.jsonl",
			examples,
			unused: { overLimit: 1500, tooLong: 12, incomplete: 3 },
		},
	},
	play: async ({ canvas }) => {
		await expect(canvas.getAllByText(/Not used/)).toHaveLength(3);
		await expect(canvas.getByText(/takes 1,000 examples: 1,500/)).toBeVisible();
	},
};

export const FromATestSet: Story = {
	args: {
		loaded: {
			fileName: null,
			examples,
			testSet: { name: "trivia", version: 2, maxTokens: null },
		},
	},
};

export const TypedByHand: Story = { args: { loaded: null } };
