import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { userEvent } from "storybook/test";
import { NO_PLAYGROUND_OPTIONS, PlaygroundOptions } from "./PlaygroundOptions";

const meta = {
	component: PlaygroundOptions,
	args: { value: NO_PLAYGROUND_OPTIONS, onChange: () => {} },
	render: function Render() {
		const [value, setValue] = useState(NO_PLAYGROUND_OPTIONS);
		return (
			<div className="@container max-w-2xl">
				<PlaygroundOptions value={value} onChange={setValue} />
			</div>
		);
	},
} satisfies Meta<typeof PlaygroundOptions>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

export const Open: Story = {
	play: async ({ canvas }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Options" }));
		await userEvent.type(
			await canvas.findByLabelText("System prompt"),
			"Answer in one word.",
		);
	},
};
