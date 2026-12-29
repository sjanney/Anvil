import type { Meta, StoryObj } from "@storybook/react-vite";
import { createRootRoute } from "@tanstack/react-router";
import { type ContextType, useEffect, useState } from "react";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { withPierreWorkerPool } from "renderer/lib/storybook/withPierreWorkerPool";
import { HostWorkspacesContext } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { LocalHostServiceContext } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { TagFolderWorkspacesContext } from "renderer/routes/_authenticated/providers/TagFolderWorkspacesProvider";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Route as TeamsRoute } from "../../page";

const HOST = {
	machineId: "story-machine",
	activeHostUrl: null,
} as NonNullable<ContextType<typeof LocalHostServiceContext>>;
const WORKSPACES = {
	workspaces: [],
	archivedWorkspaces: [],
	findWorkspace: () => undefined,
	isReady: true,
	hostsSettled: true,
} as unknown as NonNullable<ContextType<typeof HostWorkspacesContext>>;
const FOLDERS = {
	workspaces: [],
	cloudWorkspaceIds: new Set<string>(),
	isReady: true,
};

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
			<HostWorkspacesContext.Provider value={WORKSPACES}>
				<TagFolderWorkspacesContext.Provider value={FOLDERS}>
					<div
						className="fixed inset-y-0 left-0 bg-background"
						style={{ width: width ?? "100%" }}
						data-story-frame
					>
						<StoryRouter routeTree={routeTree} initialPath="/training/teams" />
					</div>
				</TagFolderWorkspacesContext.Provider>
			</HostWorkspacesContext.Provider>
		</LocalHostServiceContext.Provider>
	);
}

const meta = {
	component: DemoTeams,
	parameters: { layout: "fullscreen" },
	decorators: [withPierreWorkerPool],
} satisfies Meta<typeof DemoTeams>;
export default meta;

type Story = StoryObj<typeof meta>;

export const ShowsAWorkerBesideItsTeam: Story = {
	args: { width: 1400 },
	play: async ({ canvas }) => {
		await userEvent.click(
			await canvas.findByRole("button", { name: "Fine-tune with two ranks" }),
		);
		const pane = await canvas.findByRole("complementary", {
			name: "Fine-tune with two ranks",
		});
		await within(pane).findByRole("textbox");
		await userEvent.click(within(pane).getByRole("tab", { name: "Task" }));
		await expect(
			within(pane).getByText("support-assistant-train"),
		).toBeVisible();
		await userEvent.click(within(pane).getByRole("button", { name: "Close" }));
		await expect(pane).not.toBeInTheDocument();
		await expect(
			canvas.getByRole("heading", { name: "Support assistant" }),
		).toBeVisible();
	},
};

export const ShowsTheResultOfAFinishedTask: Story = {
	play: async ({ canvas }) => {
		await userEvent.click(
			await canvas.findByRole("button", { name: "Clean the support tickets" }),
		);
		await expect(await canvas.findByText(/212 duplicates/)).toBeVisible();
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
		await expect(
			canvas.queryByRole("heading", { name: "Needs you" }),
		).toBeNull();
	},
};

/** The question of a worker shows when it comes, not only when the page opens. */
export const ShowsAQuestionThatComesLater: Story = {
	play: async ({ canvas }) => {
		await canvas.findByRole("heading", { name: "Support assistant" });
		useAnvilDemoStore.getState().update((demo) => ({
			...demo,
			teams: demo.teams.map((team) => ({
				...team,
				tasks: team.tasks.map((task) =>
					task.key === "train"
						? { ...task, status: "blocked", reason: "Which learning rate?" }
						: task,
				),
			})),
		}));
		await expect(
			await canvas.findByText("Which learning rate?", {}, { timeout: 4500 }),
		).toBeVisible();
	},
};

export const StartsAStoppedTaskAgain: Story = {
	play: async ({ canvas }) => {
		const stop = "Stop Fine-tune with two ranks";
		await userEvent.click(await canvas.findByRole("button", { name: stop }));
		await expect(
			await canvas.findByText("Other tasks wait for this one."),
		).toBeVisible();
		await expect(canvas.queryByRole("button", { name: stop })).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "Start again" }));
		await canvas.findByRole("button", { name: stop });
		await expect(
			canvas.queryByText("Other tasks wait for this one."),
		).toBeNull();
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
		await userEvent.click(
			await canvas.findByRole("button", { name: "Support assistant" }),
		);
		await userEvent.click(
			await canvas.findByRole("button", { name: "Clean the support tickets" }),
		);
		await expect(await canvas.findByText(/212 duplicates/)).toBeVisible();
		await expect(
			canvas.queryByRole("heading", { name: "Support assistant" }),
		).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "Close" }));
		await canvas.findByRole("heading", { name: "Support assistant" });
	},
};

/** The list gives its room to the worker. */
export const Medium: Story = {
	args: { width: 860 },
	play: async ({ canvas }) => {
		await userEvent.click(
			await canvas.findByRole("button", { name: "Fine-tune with two ranks" }),
		);
		await canvas.findByRole("complementary", {
			name: "Fine-tune with two ranks",
		});
		await canvas.findByRole("heading", { name: "Support assistant" });
		await expect(
			canvas.queryByRole("button", { name: "Tokenizer study" }),
		).toBeNull();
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
