import type { Meta, StoryObj } from "@storybook/react-vite";
import { createRootRoute } from "@tanstack/react-router";
import { type ComponentProps, useState } from "react";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { expect, fn, userEvent, within } from "storybook/test";
import { CostsPane } from "./CostsPane";
import { COSTS, NOW } from "./fixtures";

function Framed(props: ComponentProps<typeof CostsPane>) {
	const [route] = useState(() =>
		createRootRoute({ component: () => <CostsPane {...props} /> }),
	);
	return (
		<div className="fixed inset-0 flex bg-background">
			<StoryRouter routeTree={route} initialPath="/" />
		</div>
	);
}

const meta = {
	component: CostsPane,
	render: (args) => <Framed {...args} />,
	parameters: { layout: "fullscreen" },
	args: {
		costs: COSTS,
		error: null,
		projectNames: new Map([
			["support", "Support model"],
			["legal", "Contract tagger"],
		]),
		now: NOW,
		onChangeLimits: fn(),
	},
} satisfies Meta<typeof CostsPane>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Month: Story = {
	play: async ({ canvas }) => {
		await userEvent.click(
			await canvas.findByRole("combobox", { name: "Started by" }),
		);
		await userEvent.click(
			await within(document.body).findByRole("option", { name: "You" }),
		);
		await expect(
			canvas.queryByRole("row", { name: /rank 8/ }),
		).not.toBeInTheDocument();
		await userEvent.click(canvas.getByRole("radio", { name: "Project" }));
		await expect(canvas.getByRole("list")).toHaveTextContent("Support model");
	},
};

export const PaidRunsOff: Story = {
	args: {
		costs: {
			...COSTS,
			spentUsd: 0,
			reservedUsd: 0,
			limits: { maxUsdPerMonth: 0, maxUsdPerRun: 0 },
			charges: [],
		},
	},
};

export const Loading: Story = { args: { costs: undefined } };
