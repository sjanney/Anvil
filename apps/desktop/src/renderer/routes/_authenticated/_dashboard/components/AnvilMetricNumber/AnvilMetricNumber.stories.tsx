import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@superset/ui/button";
import { useState } from "react";
import { expect, userEvent, waitFor } from "storybook/test";
import { AnvilMetricNumber } from "./AnvilMetricNumber";

const meta = {
	component: AnvilMetricNumber,
	args: {
		metric: "loss",
		value: 1.331,
		className: "p-6 text-2xl tabular-nums",
	},
} satisfies Meta<typeof AnvilMetricNumber>;
export default meta;

type Story = StoryObj<typeof meta>;

export const FirstValue: Story = {
	play: async ({ canvas }) => {
		await expect(canvas.getByText("1.331")).toBeVisible();
	},
};

export const CountsToTheNextValue: Story = {
	render: function Render() {
		const [value, setValue] = useState(2);
		return (
			<div className="flex items-center gap-3 p-6">
				<span data-testid="number">
					<AnvilMetricNumber metric="loss" value={value} />
				</span>
				<Button size="sm" onClick={() => setValue(1.5)}>
					Next
				</Button>
			</div>
		);
	},
	play: async ({ canvas }) => {
		const number = canvas.getByTestId("number");
		await expect(number).toHaveTextContent("2");
		await userEvent.click(canvas.getByRole("button", { name: "Next" }));
		await waitFor(() => expect(number).toHaveTextContent(/^1\.5$/));
	},
};
