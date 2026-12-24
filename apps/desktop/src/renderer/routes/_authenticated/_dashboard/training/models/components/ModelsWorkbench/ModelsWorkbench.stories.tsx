import type { Meta, StoryObj } from "@storybook/react-vite";
import { createRootRoute } from "@tanstack/react-router";
import { type ContextType, useEffect, useState } from "react";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { LocalHostServiceContext } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { expect, userEvent, within } from "storybook/test";
import { Route as ModelsRoute } from "../../page";

const HOST = {
	machineId: "story-machine",
	activeHostUrl: null,
} as NonNullable<ContextType<typeof LocalHostServiceContext>>;

function DemoModels({ path, width }: { path: string; width?: number }) {
	const [routeTree] = useState(() => {
		useAnvilDemoStore.getState().enable();
		const rootRoute = createRootRoute();
		return rootRoute.addChildren([
			ModelsRoute.update({
				id: "/training/models/",
				path: "/training/models/",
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
				<StoryRouter routeTree={routeTree} initialPath={path} />
			</div>
		</LocalHostServiceContext.Provider>
	);
}

const meta = {
	component: DemoModels,
	parameters: { layout: "fullscreen" },
	args: { path: "/training/models" },
} satisfies Meta<typeof DemoModels>;
export default meta;

type Story = StoryObj<typeof meta>;

const title = (name: string) => ({ name, level: 1 });

export const FitsOnOneGpu: Story = {
	play: async ({ canvas }) => {
		await canvas.findByRole("heading", title("Qwen3-4B-Instruct-2507"));
		await expect(
			await canvas.findByRole("heading", { name: /^Fits on one GPU with/ }),
		).toBeVisible();
		const full = within(
			canvas.getByRole("row", { name: /Train every weight/ }),
		);
		await expect(full.getByText("Too large")).toBeVisible();
		await expect(
			canvas.getByRole("columnheader", { name: "Peak memory" }),
		).toBeVisible();
		await expect(
			canvas.getByRole("button", { name: "Fine-tune" }),
		).toBeEnabled();
		await expect(
			canvas.getByRole("button", { name: "Ask an agent" }),
		).toBeEnabled();
	},
};

export const KeyboardMovesTheOpenModel: Story = {
	play: async ({ canvas }) => {
		const first = await canvas.findByRole("button", {
			name: /^Qwen3-4B-Instruct-2507/,
		});
		first.focus();
		await userEvent.keyboard("{ArrowDown}");
		await expect(document.activeElement).toHaveAttribute(
			"aria-current",
			"page",
		);
		await expect(
			canvas.queryByRole("heading", title("Qwen3-4B-Instruct-2507")),
		).not.toBeInTheDocument();
	},
};

export const NeedsALicense: Story = {
	args: { path: "/training/models?id=meta-llama/Llama-3.2-1B-Instruct" },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByText(/accept its license on Hugging Face/),
		).toBeVisible();
	},
};

export const Datasets: Story = {
	args: { path: "/training/models?tab=datasets" },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("heading", {
				name: "Ready for fine-tuning as it is",
			}),
		).toBeVisible();
		await expect(canvas.getByText(/2,400 rows/)).toBeVisible();
		await expect(
			canvas.getByRole("button", { name: "Use for a new run" }),
		).toBeEnabled();
		await expect(
			canvas.getByRole("button", { name: "Ask an agent" }),
		).toBeEnabled();
		await expect(
			canvas.getByRole("heading", { name: "Runs that used it" }),
		).toBeVisible();
	},
};

export const OnThisMachine: Story = {
	args: { path: "/training/models?tab=downloaded" },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("heading", { name: "Your checkpoints" }),
		).toBeVisible();
		await expect(canvas.getByText(/ free$/)).toBeVisible();
	},
};

export const NarrowWindow: Story = {
	args: { width: 520 },
	play: async ({ canvas }) => {
		await userEvent.click(
			await canvas.findByRole("button", { name: /^Qwen3-4B-Instruct-2507/ }),
		);
		await canvas.findByRole("heading", title("Qwen3-4B-Instruct-2507"));
		await userEvent.click(canvas.getByRole("button", { name: "Models" }));
		await expect(
			await canvas.findByRole("tab", { name: "Models" }),
		).toBeVisible();
	},
};
