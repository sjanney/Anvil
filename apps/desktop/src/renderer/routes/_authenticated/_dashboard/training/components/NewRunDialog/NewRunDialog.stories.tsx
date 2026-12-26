import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ComponentProps, useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { PROJECTS } from "../../fixtures";
import { SavedFiles } from "../SavedFiles";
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

export const FilesThatWillBeSaved: Story = {
	args: {
		filesToSave: () => (
			<SavedFiles
				isPreview
				files={[
					{
						path: "data/customer-notes.jsonl",
						change: "new",
						sizeBytes: 482_113,
					},
				]}
				total={1}
				totalBytes={482_113}
			/>
		),
	},
	play: async ({ args }) => {
		const dialog = within(document.body);
		await userEvent.click(
			await dialog.findByRole("button", { name: /will save 1 uncommitted/ }),
		);
		const shown = await dialog.findByText("data/customer-notes.jsonl");
		await waitFor(() => expect(shown).toBeVisible());
		await expect(args.onLaunch).not.toHaveBeenCalled();
	},
};

export const StaysOpenWhenFocusLeaves: Story = {
	render: (args) => (
		<>
			<button type="button">Outside</button>
			<NewRunDialog {...args} />
		</>
	),
	play: async ({ args }) => {
		const body = within(document.body);
		const dialog = await body.findByRole("dialog");
		await waitFor(() => expect(dialog).toContainElement(focused()));
		body.getByText("Outside").focus();
		await expect(args.onOpenChange).not.toHaveBeenCalled();
	},
};

const focused = () => document.activeElement as HTMLElement | null;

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
		const field = await dialog.findByText("name", { selector: "code" });
		await expect(field.parentElement).toHaveTextContent("Enter a value.");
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
	args: {
		guidedAvailable: true,
		compute: COMPUTE,
		dataCheck: ({ dataset }) => <p>Checked {dataset}</p>,
	},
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
		const shown = await dialog.findByText("Apple M4 Pro");
		await waitFor(() => expect(shown).toBeVisible());
		await waitFor(() =>
			expect(dialog.getByText("Checked data/tickets.jsonl")).toBeVisible(),
		);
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
		await waitFor(() =>
			expect(dialog.getByText("Tiny text model")).toBeVisible(),
		);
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

const PLACES: ComponentProps<typeof NewRunDialog>["places"] = {
	support: "ready",
	machines: [
		{
			id: "0b8f6a52-1f0d-4d3c-9a57-6b0a2f0e8c11",
			name: "lab-box",
			target: "shop@lab-box",
			interpreter: "python3",
			createdAt: 0,
			lastCheck: null,
		},
		{
			id: "6f0c2a9e-2f4b-4b0e-8d2a-1c9e5b7a3d40",
			name: "old-server",
			target: "shop@old-server",
			interpreter: "python3",
			createdAt: 0,
			lastCheck: {
				checkedAt: 0,
				reachable: false,
				problem: "Connection timed out",
				platform: null,
				python: null,
				gpus: [],
				memoryBytes: null,
				freeDiskBytes: null,
			},
		},
	],
	providers: [
		{ provider: "runpod", supported: true, connected: true, problem: null },
		{ provider: "baseten", supported: false, connected: false, problem: null },
	],
	gpus: {
		runpod: [
			{
				gpuType: "NVIDIA GeForce RTX 4090",
				name: "RTX 4090",
				memoryGiB: 24,
				usdPerHour: 0.69,
				available: true,
			},
			{
				gpuType: "NVIDIA H100 80GB HBM3",
				name: "H100",
				memoryGiB: 80,
				usdPerHour: 2.99,
				available: true,
			},
		],
	},
	costs: {
		monthStart: 0,
		spentUsd: 8.63,
		reservedUsd: 0,
		limits: { maxUsdPerMonth: 20, maxUsdPerRun: 5 },
		charges: [],
	},
};

export const NeedsPackages: Story = {
	args: {
		guidedAvailable: true,
		compute: COMPUTE,
		places: PLACES,
		setup: <button type="button">Set up training</button>,
	},
	play: async () => {
		const dialog = within(document.body);
		const setup = () =>
			dialog.queryByRole("button", { name: "Set up training" });
		await dialog.findByRole("combobox", { name: "Recipe" });
		await expect(setup()).toBeInTheDocument();
		await userEvent.click(dialog.getByRole("radio", { name: /RTX 4090/ }));
		await expect(setup()).not.toBeInTheDocument();
	},
};

export const RentedGpu: Story = {
	args: {
		guidedAvailable: true,
		compute: COMPUTE,
		places: PLACES,
		initialFineTune: {
			model: "Qwen/Qwen3-4B",
			dataset: "data/tickets.jsonl",
		},
	},
	play: async ({ args }) => {
		const dialog = within(document.body);
		await expect(
			await dialog.findByRole("radio", { name: /H100/ }),
		).toBeDisabled();
		await expect(
			dialog.getByRole("radio", { name: /old-server/ }),
		).toBeDisabled();
		await userEvent.click(dialog.getByRole("radio", { name: /RTX 4090/ }));
		await userEvent.click(dialog.getByRole("button", { name: "Review" }));
		await userEvent.click(
			dialog.getByRole("button", { name: "Start, up to $1.61" }),
		);
		await expect(args.onLaunch).toHaveBeenCalledWith(
			expect.objectContaining({
				place: {
					kind: "provider",
					provider: "runpod",
					gpuType: "NVIDIA GeForce RTX 4090",
				},
				maxMinutes: 120,
			}),
		);
	},
};

export const PaidRunsOff: Story = {
	args: {
		guidedAvailable: true,
		compute: COMPUTE,
		places: {
			...PLACES,
			costs: {
				monthStart: 0,
				spentUsd: 0,
				reservedUsd: 0,
				limits: { maxUsdPerMonth: 0, maxUsdPerRun: 0 },
				charges: [],
			},
		},
	},
	play: async ({ canvasElement }) => {
		const dialog = within(canvasElement.ownerDocument.body);
		await waitFor(() =>
			expect(dialog.getByRole("combobox", { name: "Project" })).toHaveFocus(),
		);
	},
};

export const OlderHost: Story = {
	args: {
		guidedAvailable: true,
		compute: COMPUTE,
		places: {
			support: "old",
			machines: [],
			providers: [],
			gpus: {},
			costs: undefined,
		},
	},
	play: async () => {
		const dialog = within(document.body);
		await dialog.findByRole("button", { name: "Review" });
		await expect(
			dialog.queryByRole("group", { name: "Run on" }),
		).not.toBeInTheDocument();
		await expect(
			dialog.queryByRole("combobox", { name: "Time limit" }),
		).not.toBeInTheDocument();
	},
};

export const SettingOutOfRange: Story = {
	args: {
		guidedAvailable: true,
		initialFineTune: { model: "Qwen/Qwen3-0.6B", learningRate: 0 },
	},
	play: async ({ args }) => {
		const dialog = within(document.body);
		await userEvent.click(
			await dialog.findByRole("button", { name: "Review" }),
		);
		await expect(
			await dialog.findByRole("spinbutton", { name: "Learning rate" }),
		).toHaveAccessibleDescription("Enter a number greater than 0.");
		await expect(
			dialog.getByRole("textbox", { name: "Dataset" }),
		).toHaveAccessibleDescription("Enter a value.");
		await expect(dialog.queryByText(/learningRate/)).not.toBeInTheDocument();
		await expect(args.onLaunch).not.toHaveBeenCalled();
	},
};

export const ExplainsASetting: Story = {
	args: { guidedAvailable: true },
	play: async () => {
		const dialog = within(document.body);
		await userEvent.click(
			await dialog.findByRole("button", { name: "Training settings" }),
		);
		await userEvent.click(
			await dialog.findByRole("button", {
				name: "What does “Learning rate” mean?",
			}),
		);
		await waitFor(() =>
			expect(
				within(document.body).getByText(
					/How much the model changes at each step/,
				),
			).toBeVisible(),
		);
		await userEvent.keyboard("{Escape}");
		await waitFor(() =>
			expect(
				dialog.getByRole("spinbutton", { name: "Learning rate" }),
			).toBeVisible(),
		);
	},
};

export const KeepsWhatWasTyped: Story = {
	args: { guidedAvailable: true, draftKey: "story" },
	render: function Reopens(args) {
		const [open, setOpen] = useState(true);
		return (
			<>
				<button type="button" onClick={() => setOpen(true)}>
					Open again
				</button>
				{open && <NewRunDialog {...args} onOpenChange={() => setOpen(false)} />}
			</>
		);
	},
	play: async ({ canvas }) => {
		const dialog = within(document.body);
		await userEvent.type(
			await dialog.findByRole("textbox", { name: "Dataset" }),
			"data/tickets.jsonl",
		);
		await userEvent.keyboard("{Escape}");
		await userEvent.click(canvas.getByRole("button", { name: "Open again" }));
		await expect(
			await dialog.findByRole("textbox", { name: "Dataset" }),
		).toHaveValue("data/tickets.jsonl");
	},
};
