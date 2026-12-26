import type { Meta, StoryObj } from "@storybook/react-vite";
import { createRootRoute } from "@tanstack/react-router";
import { type ContextType, useEffect, useState } from "react";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { LocalHostServiceContext } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { expect, userEvent, waitFor } from "storybook/test";
import { Route as TeamsRoute } from "../../page";

const HOST = {
	machineId: "story-machine",
	activeHostUrl: null,
} as NonNullable<ContextType<typeof LocalHostServiceContext>>;

function DemoTeams({ width, isEmpty }: { width?: number; isEmpty?: boolean }) {
	const [routeTree] = useState(() => {
		const { enable, update } = useAnvilDemoStore.getState();
		enable();
		if (isEmpty) update((demo) => ({ ...demo, teams: [] }));
		const rootRoute = createRootRoute();
		return rootRoute.addChildren([
			TeamsRoute.update({
				id: "/training/teams/",
				path: "/training/teams/",
				getParentRoute: () => rootRoute,
			} as never),
		]);
	});
	useEffect(() => () => useAnvilDemoStore.getState().disable(), []);
	return (
		<LocalHostServiceContext.Provider value={HOST}>
			<div
				className="fixed inset-y-0 left-0 bg-background"
				style={{ width: width ?? "100%" }}
				data-story-frame
			>
				<StoryRouter routeTree={routeTree} initialPath="/training/teams" />
			</div>
		</LocalHostServiceContext.Provider>
	);
}

const meta = {
	component: DemoTeams,
	parameters: { layout: "fullscreen" },
} satisfies Meta<typeof DemoTeams>;
export default meta;

type Story = StoryObj<typeof meta>;

export const ShowsWhatEachWorkerDoes: Story = {
	play: async ({ canvas }) => {
		await canvas.findByRole("heading", { name: "Support assistant" });
		await userEvent.click(
			canvas.getByRole("button", { name: "Clean the support tickets" }),
		);
		await expect(canvas.getByText(/212 duplicates/)).toBeVisible();
	},
};

export const AnswersABlockedWorker: Story = {
	play: async ({ canvas }) => {
		await expect(await canvas.findByText(/a judge model/)).toBeVisible();
		await userEvent.type(
			canvas.getByRole("textbox", { name: "Message for the worker" }),
			"Exact match{Enter}",
		);
		await waitFor(() =>
			expect(canvas.queryByText("Blocked")).not.toBeInTheDocument(),
		);
	},
};

export const StopsOneTask: Story = {
	play: async ({ canvas }) => {
		const name = "Stop Fine-tune with two ranks";
		await userEvent.click(await canvas.findByRole("button", { name }));
		await expect(await canvas.findByText("Stopped")).toBeVisible();
		await expect(canvas.queryByRole("button", { name })).toBeNull();
	},
};

export const Narrow: Story = {
	args: { width: 420 },
	play: async ({ canvas }) => {
		await userEvent.click(
			await canvas.findByRole("button", { name: "Tokenizer study" }),
		);
		await canvas.findByRole("heading", { name: "Tokenizer study" });
		await userEvent.click(canvas.getByRole("button", { name: "Teams" }));
		await canvas.findByRole("button", { name: "Support assistant" });
	},
};

export const Empty: Story = {
	args: { isEmpty: true },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("button", { name: "Start a team" }),
		).toBeVisible();
	},
};
