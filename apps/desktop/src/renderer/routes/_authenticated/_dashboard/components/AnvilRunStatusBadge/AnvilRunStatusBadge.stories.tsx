import type { RunStatus } from "@anvil/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@superset/ui/button";
import { useState } from "react";
import { expect, userEvent, waitFor } from "storybook/test";
import { AnvilRunStatusBadge } from "./AnvilRunStatusBadge";

const STATUSES: RunStatus[] = [
	"queued",
	"running",
	"canceling",
	"succeeded",
	"failed",
	"canceled",
	"interrupted",
];

const meta = {
	component: AnvilRunStatusBadge,
	args: { status: "running" },
} satisfies Meta<typeof AnvilRunStatusBadge>;
export default meta;

type Story = StoryObj<typeof meta>;

export const AllStatuses: Story = {
	render: () => (
		<div className="flex flex-wrap gap-2 p-6">
			{STATUSES.map((status) => (
				<AnvilRunStatusBadge key={status} status={status} />
			))}
		</div>
	),
};

export const Finishes: Story = {
	render: function Render() {
		const [status, setStatus] = useState<RunStatus>("running");
		return (
			<div className="flex items-center gap-3 p-6">
				<AnvilRunStatusBadge status={status} />
				<Button size="sm" onClick={() => setStatus("succeeded")}>
					Finish
				</Button>
			</div>
		);
	},
	play: async ({ canvas }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Finish" }));
		await waitFor(() => expect(canvas.getByText("Completed")).toBeVisible());
	},
};
