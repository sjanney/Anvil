import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRootRoute } from "@tanstack/react-router";
import { type ContextType, useEffect, useState } from "react";
import { demoRunId } from "renderer/lib/anvil-demo/fixtures";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { withPierreWorkerPool } from "renderer/lib/storybook/withPierreWorkerPool";
import { useDismissedStore } from "renderer/routes/_authenticated/_dashboard/stores/dismissedStore";
import { HostWorkspacesContext } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { LocalHostServiceContext } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { TagFolderWorkspacesContext } from "renderer/routes/_authenticated/providers/TagFolderWorkspacesProvider";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Route as RunRoute } from "../../$runId/page";
import { Route as CompareRoute } from "../../compare/page";
import { Route as ExperimentRoute } from "../../experiments/$experimentId/page";
import { Route as ExperimentsRoute } from "../../experiments/page";
import { Route as TrainingRoute } from "../../layout";
import { Route as IndexRoute } from "../../page";
import { useWorkbenchStore } from "../../stores/workbenchStore";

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

let storyCache: QueryClient;

function workbenchRoutes() {
	const rootRoute = createRootRoute();
	const training = TrainingRoute.update({
		id: "/training",
		path: "/training",
		getParentRoute: () => rootRoute,
	} as never);
	const child = (route: typeof RunRoute, path: string) =>
		route.update({ id: path, path, getParentRoute: () => training } as never);
	return rootRoute.addChildren([
		training.addChildren([
			child(IndexRoute as never, "/"),
			child(RunRoute, "/$runId/"),
			child(CompareRoute as never, "/compare/"),
			child(ExperimentRoute as never, "/experiments/$experimentId/"),
			child(ExperimentsRoute as never, "/experiments/"),
		]),
	]);
}

function DemoWorkbench({
	path,
	isAgentOpen,
	width,
}: {
	path: string;
	isAgentOpen: boolean;
	width?: number;
}) {
	const [cache] = useState(
		() => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
	);
	storyCache = cache;
	const [routeTree] = useState(() => {
		useAnvilDemoStore.getState().enable();
		useWorkbenchStore.getState().setAgentOpen(isAgentOpen);
		return workbenchRoutes();
	});
	useEffect(() => () => useAnvilDemoStore.getState().disable(), []);
	return (
		<LocalHostServiceContext.Provider value={HOST}>
			<HostWorkspacesContext.Provider value={WORKSPACES}>
				<TagFolderWorkspacesContext.Provider value={FOLDERS}>
					<div
						className="fixed inset-y-0 left-0 flex bg-background"
						style={{ width: width ?? "100%" }}
						data-story-frame
					>
						<QueryClientProvider client={cache}>
							<StoryRouter routeTree={routeTree} initialPath={path} />
						</QueryClientProvider>
					</div>
				</TagFolderWorkspacesContext.Provider>
			</HostWorkspacesContext.Provider>
		</LocalHostServiceContext.Provider>
	);
}

const meta = {
	component: DemoWorkbench,
	parameters: { layout: "fullscreen" },
	decorators: [withPierreWorkerPool],
	args: { path: "/training", isAgentOpen: false },
} satisfies Meta<typeof DemoWorkbench>;
export default meta;

type Story = StoryObj<typeof meta>;

const title = (name: string | RegExp) => ({ name, level: 1 });

export const OpensWhatNeedsYou: Story = {
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("button", { name: /^Approve/ }),
		).toBeEnabled();
		await userEvent.click(
			await canvas.findByRole("button", { name: "Rank 32 · support eval" }),
		);
		await expect(
			await canvas.findByRole("heading", title("Rank 32 · support eval")),
		).toBeVisible();
		await expect(
			canvas.getByText("The run could not find a file it needs."),
		).toBeVisible();
	},
};

export const ChangesARun: Story = {
	args: { path: `/training/${demoRunId("rank-32")}` },
	play: async ({ canvas }) => {
		await userEvent.click(
			await canvas.findByRole("button", { name: "Change and run" }),
		);
		const dialog = within(
			await within(document.body).findByRole("dialog", { name: "New run" }),
		);
		await expect(await dialog.findByDisplayValue(/--rank/)).toBeVisible();
		await userEvent.keyboard("{Escape}");
		await expect(
			await canvas.findByRole("heading", title("Qwen 4B · LoRA rank 32")),
		).toBeVisible();
	},
};

export const DismissesAFailure: Story = {
	args: { path: `/training/${demoRunId("rank-16")}` },
	play: async ({ canvas }) => {
		useDismissedStore.setState({ keys: [] });
		const needsYou = within(
			await canvas.findByRole("region", { name: "Needs you" }),
		);
		await expect(
			needsYou.getByRole("button", { name: "Write the held-out evaluation" }),
		).toBeVisible();
		const name = "Rank 32 · support eval";
		await userEvent.click(
			await needsYou.findByRole("button", { name: `Dismiss ${name}` }),
		);
		await waitFor(() =>
			expect(needsYou.queryByRole("button", { name })).toBeNull(),
		);
		await expect(canvas.getByRole("button", { name })).toBeVisible();
		useDismissedStore.setState({ keys: [] });
	},
};

export const RenamesPinsAndArchives: Story = {
	args: { path: `/training/${demoRunId("rank-16")}` },
	play: async ({ canvas }) => {
		const menu = async (item: string) => {
			await userEvent.click(
				await canvas.findByRole("button", { name: "More run actions" }),
			);
			await userEvent.click(
				await within(document.body).findByRole("menuitem", { name: item }),
			);
			// An item of a menu that still fades out does nothing.
			await waitFor(() =>
				expect(within(document.body).queryByRole("menu")).toBeNull(),
			);
		};
		await canvas.findByRole("heading", title("Qwen 4B · LoRA rank 16"));
		await menu("Name and tags");
		const dialog = within(
			await within(document.body).findByRole("dialog", {
				name: "Name and tags",
			}),
		);
		const name = dialog.getByRole("textbox", { name: "Name" });
		await userEvent.clear(name);
		await userEvent.type(name, "Best adapter");
		await userEvent.type(
			dialog.getByRole("textbox", { name: "Tags" }),
			"support, final",
		);
		await userEvent.click(dialog.getByRole("button", { name: "Save" }));
		await canvas.findByRole("heading", title("Best adapter"));
		await expect(canvas.getByText(/#support #final/)).toBeVisible();

		await menu("Pin");
		const pinned = within(
			await canvas.findByRole("region", { name: "Pinned" }),
		);
		await expect(
			pinned.getByRole("button", { name: "Best adapter" }),
		).toBeVisible();

		await menu("Archive");
		await waitFor(() =>
			expect(canvas.queryByRole("region", { name: "Pinned" })).toBeNull(),
		);
	},
};

export const KeepsAFilter: Story = {
	args: { path: `/training/${demoRunId("rank-16")}` },
	play: async ({ canvas }) => {
		const body = within(document.body);
		const pick = async (menu: string, role: string, item: string) => {
			await userEvent.click(await canvas.findByRole("button", { name: menu }));
			await userEvent.click(await body.findByRole(role, { name: item }));
			// An item of a menu that still fades out does nothing.
			await waitFor(() => expect(body.queryByRole("menu")).toBeNull());
		};
		await pick("Sort runs", "menuitemradio", "Size");
		await pick("Filter runs", "menuitemradio", "Completed");
		await pick("Filter runs", "menuitem", "Save this filter");
		await pick("Filter runs", "menuitemradio", "All");
		await pick("Sort runs", "menuitemradio", "Date");
		await expect(canvas.queryByRole("region", { name: "Size" })).toBeNull();

		await pick("Filter runs", "menuitemcheckbox", "Completed · Size");
		const list = await canvas.findByRole("region", { name: "Size" });
		await waitFor(() =>
			expect(within(list).getAllByRole("listitem")[0]).toHaveTextContent(/MB/),
		);
		await pick("Filter runs", "menuitem", "Remove this filter");
	},
};

export const SortedByAResult: Story = {
	args: { path: `/training/${demoRunId("rank-16")}` },
	play: async ({ canvas, canvasElement }) => {
		await userEvent.click(
			await canvas.findByRole("button", { name: "Sort runs" }),
		);
		await userEvent.click(
			await within(document.body).findByRole("menuitemradio", {
				name: "Validation loss",
			}),
		);
		const list = await canvas.findByRole("region", { name: "Validation loss" });
		await expect(
			canvas
				.getByRole("region", { name: "Needs you" })
				.querySelector("[data-run-id]"),
		).toBeNull();
		const values = within(list)
			.getAllByRole("listitem")
			.map((row) => Number(row.children[2]?.textContent))
			.filter(Number.isFinite);
		await expect(values.length).toBeGreaterThan(2);
		await expect(values).toEqual(values.toSorted((a, b) => a - b));
		await expect(canvasElement.querySelector("[data-run-id]")).toBeVisible();
	},
};

export const RunAgainOnARentedGpuAsks: Story = {
	args: { path: "/training/00000000-0000-4000-8000-000000000903" },
	play: async ({ canvas }) => {
		await userEvent.click(
			await canvas.findByRole("button", { name: "Run again" }),
		);
		const dialog = within(
			await within(document.body).findByRole("dialog", {
				name: "Start a paid run?",
			}),
		);
		await expect(
			await dialog.findByRole("button", { name: "Start, up to $4.41" }),
		).toBeEnabled();
		await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
	},
};

export const KeyboardToCompare: Story = {
	args: { path: `/training/${demoRunId("rank-16")}` },
	play: async ({ canvas }) => {
		const rank16 = await canvas.findByRole("button", { name: "LoRA rank 16" });
		await canvas.findByRole("heading", title("Qwen 4B · LoRA rank 16"));
		rank16.focus();
		await userEvent.keyboard("{ArrowDown}");
		await canvas.findByRole("heading", title("Qwen 4B · LoRA rank 32"));
		await expect(
			canvas.getByRole("button", { name: "LoRA rank 32" }),
		).toHaveFocus();
		await userEvent.keyboard("x{ArrowDown}");
		await canvas.findByRole("heading", title("Qwen 4B · LoRA rank 8"));
		await userEvent.keyboard("x");
		await canvas.findByRole("heading", title("Compare 2 runs"));
		await userEvent.keyboard("{Escape}");
		await canvas.findByRole("heading", title("Qwen 4B · LoRA rank 32"));
	},
};

export const Filter: Story = {
	args: { path: `/training/${demoRunId("rank-16")}` },
	play: async ({ canvas }) => {
		await userEvent.type(
			await canvas.findByRole("searchbox", { name: "Search runs" }),
			"bigram",
		);
		await waitFor(() =>
			expect(
				canvas.queryByRole("button", { name: "LoRA rank 16" }),
			).not.toBeInTheDocument(),
		);
		await expect(
			canvas.getByRole("button", { name: "Character bigram · CPU" }),
		).toBeVisible();
	},
};

export const Experiment: Story = {
	args: { path: "/training/experiments/00000000-0000-4000-a000-000000000001" },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("img", { name: "Result of each seed: 0.64" }),
		).toBeVisible();
	},
};

export const CodeOfARetry: Story = {
	args: { path: `/training/${demoRunId("retry")}` },
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("tab", { name: "Code" }));
		await expect(await canvas.findByText("1 file changed")).toBeVisible();
		await expect(
			canvas.getByRole("combobox", { name: "Run to compare the code with" }),
		).toHaveTextContent("Qwen 4B · long context");
	},
};

export const WithAgent: Story = {
	args: { path: `/training/${demoRunId("rank-32")}`, isAgentOpen: true },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("complementary", { name: "Agent" }),
		).toHaveTextContent(/canary/);
		await userEvent.click(
			canvas.getByRole("button", { name: "Hide the agent" }),
		);
		await userEvent.click(
			await canvas.findByRole("button", { name: "Show the agent" }),
		);
		await canvas.findByRole("complementary", { name: "Agent" });
	},
};

export const NarrowWindowShowsWhatWaits: Story = {
	args: { width: 520 },
	play: async ({ canvas }) => {
		const waiting = within(
			await canvas.findByRole("region", { name: "Needs you" }),
		);
		const [plan] = waiting.getAllByRole("button");
		if (plan) await userEvent.click(plan);
		await expect(
			await canvas.findByRole("button", { name: /^Approve/ }),
		).toBeVisible();
		await userEvent.click(canvas.getByRole("link", { name: "Runs" }));
		await expect(
			await canvas.findByRole("searchbox", { name: "Search runs" }),
		).toBeVisible();
	},
};

export const RefreshFails: Story = {
	args: { path: `/training/${demoRunId("rank-32")}`, isAgentOpen: true },
	play: async ({ canvas }) => {
		await canvas.findByRole("heading", title("Qwen 4B · LoRA rank 32"));
		useAnvilDemoStore.getState().update((demo) =>
			Object.defineProperty({ ...demo }, "runs", {
				get: () => {
					throw new Error("Failed to fetch");
				},
			}),
		);
		await storyCache.refetchQueries();
		await expect(await canvas.findAllByRole("status")).not.toHaveLength(0);
		await expect(
			canvas.getByRole("button", { name: "LoRA rank 32" }),
		).toBeVisible();
		await expect(
			canvas.getByRole("complementary", { name: "Agent" }),
		).toBeVisible();
		await expect(
			canvas.queryByText("This training run is not on this machine."),
		).not.toBeInTheDocument();
	},
};

export const NewExperimentOpensAgain: Story = {
	args: { path: `/training/${demoRunId("rank-16")}` },
	play: async ({ canvas }) => {
		const body = within(document.body);
		const open = async () => {
			await userEvent.click(await canvas.findByRole("button", { name: "New" }));
			await userEvent.click(
				await body.findByRole("menuitem", { name: "New experiment" }),
			);
			return within(
				await body.findByRole("dialog", { name: "New experiment" }),
			);
		};
		await open();
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(body.queryByRole("dialog")).not.toBeInTheDocument(),
		);
		const dialog = await open();
		await userEvent.type(
			dialog.getByRole("textbox", { name: "Goal" }),
			"Lower the validation loss",
		);
		await userEvent.clear(
			dialog.getByRole("spinbutton", { name: "Most runs" }),
		);
		await userEvent.click(
			dialog.getByRole("button", { name: "Start with an agent" }),
		);
		await expect(await dialog.findByRole("alert")).toHaveTextContent(
			"Enter 1 or more.",
		);
	},
};
