import type { Meta, StoryObj } from "@storybook/react-vite";
import { createRootRoute } from "@tanstack/react-router";
import { type ContextType, useEffect, useState } from "react";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { LocalHostServiceContext } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Route as ComputeRoute } from "../../page";

const HOST = {
	machineId: "story-machine",
	activeHostUrl: null,
} as NonNullable<ContextType<typeof LocalHostServiceContext>>;

function DemoCompute({ path, width }: { path: string; width?: number }) {
	const [routeTree] = useState(() => {
		useAnvilDemoStore.getState().enable();
		const rootRoute = createRootRoute();
		return rootRoute.addChildren([
			ComputeRoute.update({
				id: "/training/compute/",
				path: "/training/compute/",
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
	component: DemoCompute,
	parameters: { layout: "fullscreen" },
	args: { path: "/training/compute" },
} satisfies Meta<typeof DemoCompute>;
export default meta;

type Story = StoryObj<typeof meta>;

const title = (name: string) => ({ name, level: 1 });

export const Overview: Story = {
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("heading", { name: "GPU 0 can take a run" }),
		).toBeVisible();
		await expect(
			await canvas.findByRole("img", { name: "Usage and memory of GPU 1" }),
		).toBeVisible();
		const waiting = within(
			canvas.getByRole("row", { name: /TinyStories · held-out prompts/ }),
		);
		await expect(
			waiting.getByText("Starts when this machine is free"),
		).toBeVisible();
	},
};

export const KeyboardOpensAGpu: Story = {
	play: async ({ canvas }) => {
		const overview = await canvas.findByRole("button", { name: /^Overview/ });
		overview.focus();
		await userEvent.keyboard("{ArrowDown}{ArrowDown}");
		await canvas.findByRole("heading", title("GPU 0 NVIDIA RTX 4090"));
		await expect(
			canvas.getByText(/Something other than a run uses/),
		).toBeVisible();
		await expect(canvas.getByText("51°C")).toBeVisible();
		await userEvent.click(canvas.getByRole("radio", { name: "2 hours" }));
		await waitFor(() =>
			expect(canvas.queryByText("5m ago")).not.toBeInTheDocument(),
		);
	},
};

export const TrainingGpu: Story = {
	args: { path: "/training/compute?view=gpu-1" },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("heading", {
				name: "Training TinyStories · 15M transformer",
			}),
		).toBeVisible();
		await expect(
			canvas.queryByText("What fits in the free memory"),
		).not.toBeInTheDocument();
	},
};

export const Costs: Story = {
	args: { path: "/training/compute?view=costs" },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("heading", title("Costs")),
		).toBeVisible();
		await expect(
			(await canvas.findAllByText("Support tickets · rank 32"))[0],
		).toBeVisible();
	},
};

export const OtherMachine: Story = {
	play: async ({ canvas }) => {
		await userEvent.click(
			(
				await canvas.findAllByRole("button", { name: /^lab-box/ })
			)[0] as Element,
		);
		await expect(
			await canvas.findByRole("heading", {
				name: "Training Contract tagger · seed 1",
			}),
		).toBeVisible();
	},
};

export const RentedGpus: Story = {
	play: async ({ canvas }) => {
		await userEvent.click(
			(await canvas.findAllByRole("button", { name: /^Runpod/ }))[0] as Element,
		);
		await expect(
			await canvas.findByRole("heading", title("Runpod")),
		).toBeVisible();
	},
};

export const Cpu: Story = { args: { path: "/training/compute?view=cpu" } };

export const Storage: Story = {
	args: { path: "/training/compute?view=storage" },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("heading", { name: /^Models and runs use/ }),
		).toBeVisible();
		await expect(
			canvas.getByRole("button", { name: "Delete Qwen 4B · LoRA rank 16" }),
		).toBeEnabled();
	},
};

export const StorageOfCode: Story = {
	args: { path: "/training/compute?view=storage" },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("link", { name: "lora-rank-sweep" }),
		).toHaveAttribute("href", expect.stringContaining("/workspace/demo-rank"));
		await expect(canvas.getByText(/saved code of runs/)).toBeVisible();
	},
};

export const StorageOldCheckpoints: Story = {
	args: { path: "/training/compute?view=storage" },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByText(/^Old checkpoints use 396 MB/),
		).toBeVisible();
		await expect(
			canvas.getByRole("button", { name: "Remove old checkpoints" }),
		).toBeEnabled();
	},
};

export const StoragePicksSeveral: Story = {
	args: { path: "/training/compute?view=storage" },
	play: async ({ canvas }) => {
		const boxes = await canvas.findAllByRole("checkbox", { name: /^Select / });
		const free = boxes.filter((box) => !box.hasAttribute("disabled"));
		await userEvent.click(free[0] as Element);
		await userEvent.click(free[1] as Element);
		await expect(canvas.getByRole("status")).toHaveTextContent(
			/^2 selected · /,
		);
		await expect(canvas.getByRole("button", { name: "Delete" })).toBeEnabled();
		await userEvent.click(canvas.getByRole("button", { name: "Clear" }));
		await expect(canvas.queryByRole("status")).not.toBeInTheDocument();
	},
};

export const LimitsSaveOnlyAChange: Story = {
	args: { path: "/training/compute?view=limits" },
	play: async ({ canvas }) => {
		const hours = await canvas.findByLabelText("Longest run (hours)");
		const save = canvas.getByRole("button", { name: "Save" });
		await expect(save).toBeDisabled();
		await userEvent.clear(hours);
		await userEvent.type(hours, "12");
		await expect(save).toBeEnabled();
		await userEvent.click(canvas.getByRole("button", { name: "Discard" }));
		await expect(canvas.getByLabelText("Longest run (hours)")).not.toHaveValue(
			12,
		);
		await userEvent.type(
			canvas.getByLabelText("Stop a silent run after (minutes)"),
			"0",
		);
		await userEvent.click(save);
		await expect(
			await canvas.findByRole("button", { name: "Save" }),
		).toBeDisabled();
	},
};

export const NarrowWindow: Story = {
	args: { width: 520 },
	play: async ({ canvas }) => {
		await userEvent.click(
			await canvas.findByRole("button", { name: /^Storage/ }),
		);
		await canvas.findByRole("heading", title("Storage"));
		await userEvent.click(canvas.getByRole("button", { name: "Compute" }));
		await expect(
			await canvas.findByRole("button", { name: /^Limits/ }),
		).toBeVisible();
	},
};
