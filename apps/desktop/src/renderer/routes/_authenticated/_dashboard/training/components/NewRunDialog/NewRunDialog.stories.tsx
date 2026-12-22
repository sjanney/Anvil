import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { PROJECTS } from "../../fixtures";
import { NewRunDialog } from "./NewRunDialog";

const meta = {
	component: NewRunDialog,
	args: {
		open: true,
		onOpenChange: fn(),
		projects: PROJECTS.slice(0, 1),
		isLaunching: false,
		launchError: null,
		guidedAvailable: false,
		onLaunch: fn(),
		onAskAgent: fn(),
		onAddProject: fn(),
	},
} satisfies Meta<typeof NewRunDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const NoProjects: Story = {
	args: { projects: [] },
	play: async ({ args }) => {
		const body = within(document.body);
		await userEvent.click(
			await body.findByRole("button", { name: "Add project folder" }),
		);
		await expect(args.onAddProject).toHaveBeenCalled();
		await expect(
			body.getByRole("button", { name: "Start run" }),
		).toBeDisabled();
	},
};

export const StartsExample: Story = {
	play: async ({ args }) => {
		const dialog = within(document.body);
		await userEvent.click(
			await dialog.findByRole("button", { name: "Use example" }),
		);
		await userEvent.click(dialog.getByRole("button", { name: "Start run" }));
		await waitFor(() =>
			expect(args.onLaunch).toHaveBeenCalledWith({
				projectId: "proj-support",
				spec: {
					version: 1,
					name: "Linear regression",
					command: "python3",
					args: ["-u", "docs/anvil/starter/linear_regression.py"],
					gpuIds: [],
				},
			}),
		);
	},
};

export const InvalidSpec: Story = {
	play: async ({ args }) => {
		const dialog = within(document.body);
		await userEvent.type(
			await dialog.findByRole("textbox", { name: "Run spec" }),
			'{{"version": 1, "name": ""}',
		);
		await userEvent.click(dialog.getByRole("button", { name: "Start run" }));
		await expect(await dialog.findByRole("alert")).toHaveTextContent("name");
		await expect(args.onLaunch).not.toHaveBeenCalled();
	},
};

export const LaunchFailed: Story = {
	args: {
		projects: PROJECTS,
		launchError: "The project is unavailable on this host.",
	},
};

const COMPUTE: ComponentProps<typeof NewRunDialog>["compute"] = {
	python: "Python 3.12",
	processor: { name: "Apple M4 Pro", cores: 12 },
	appleGpu: { name: "Apple M4 Pro" },
	memoryBytes: 24 * 1024 ** 3,
	gpus: [],
	freeDiskBytes: null,
	interpreter: "/usr/local/bin/python3",
};

async function chooseRecipe(name: string) {
	const dialog = within(document.body);
	await userEvent.click(
		await dialog.findByRole("combobox", { name: "Recipe" }),
	);
	await userEvent.click(await dialog.findByRole("option", { name }));
}

export const FineTune: Story = {
	args: { guidedAvailable: true, compute: COMPUTE },
	play: async ({ args }) => {
		const dialog = within(document.body);
		await userEvent.type(
			await dialog.findByRole("combobox", { name: "Base model" }),
			"Qwen/Qwen3-0.6B",
		);
		await userEvent.type(
			dialog.getByRole("textbox", { name: "Dataset" }),
			"data/tickets.jsonl",
		);
		await userEvent.click(dialog.getByRole("button", { name: "Review" }));
		await expect(await dialog.findByText("Apple M4 Pro")).toBeVisible();
		await userEvent.click(dialog.getByRole("button", { name: "Start run" }));
		await expect(args.onLaunch).toHaveBeenCalledWith({
			projectId: "proj-support",
			run: {
				recipe: "lora",
				name: "Qwen3-0.6B · tickets",
				model: "Qwen/Qwen3-0.6B",
				dataset: "data/tickets.jsonl",
				steps: 200,
				examples: 1000,
				rank: 16,
				learningRate: 0.0002,
			},
		});
	},
};

export const LinearRegression: Story = {
	args: { guidedAvailable: true },
	play: async ({ args }) => {
		const dialog = within(document.body);
		await chooseRecipe("Linear regression");
		await userEvent.click(dialog.getByRole("button", { name: "Review" }));
		await expect(args.onLaunch).not.toHaveBeenCalled();
		await userEvent.click(dialog.getByRole("button", { name: "Start run" }));
		await expect(args.onLaunch).toHaveBeenCalledWith({
			projectId: "proj-support",
			run: { recipe: "linear-regression", name: "Linear regression" },
		});
	},
};

export const TinyTextModel: Story = {
	args: { guidedAvailable: true, compute: COMPUTE },
	play: async ({ args }) => {
		const dialog = within(document.body);
		await chooseRecipe("Tiny text model");
		const name = dialog.getByRole("textbox", { name: "Name" });
		await userEvent.clear(name);
		await userEvent.type(name, "Character model");
		await userEvent.click(dialog.getByRole("button", { name: "Review" }));
		await expect(dialog.getByText("Tiny text model")).toBeVisible();
		await expect(args.onLaunch).not.toHaveBeenCalled();
		await userEvent.click(dialog.getByRole("button", { name: "Start run" }));
		await expect(args.onLaunch).toHaveBeenCalledWith({
			projectId: "proj-support",
			run: {
				recipe: "project-script",
				name: "Character model",
				command: "/usr/local/bin/python3",
				args: ["-u", "-c", expect.stringContaining("validation_loss")],
				gpuIds: [],
			},
		});
	},
};
