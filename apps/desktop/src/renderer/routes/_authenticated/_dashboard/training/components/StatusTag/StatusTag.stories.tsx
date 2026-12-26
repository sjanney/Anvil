import type { Meta, StoryObj } from "@storybook/react-vite";
import { StatusTag } from "./StatusTag";

const meta = {
	component: StatusTag,
	args: { tone: "highlight", children: "Approve?" },
} satisfies Meta<typeof StatusTag>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Tones: Story = {
	render: () => (
		<div className="flex gap-2">
			<StatusTag tone="highlight">Approve?</StatusTag>
			<StatusTag tone="warning">No answer</StatusTag>
			<StatusTag tone="problem">Failed</StatusTag>
		</div>
	),
};
