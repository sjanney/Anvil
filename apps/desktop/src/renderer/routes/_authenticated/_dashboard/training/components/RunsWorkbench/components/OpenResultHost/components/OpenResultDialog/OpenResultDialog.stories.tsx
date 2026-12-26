import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { OpenResultDialog } from "./OpenResultDialog";

const result = {
	name: "Qwen 4B · LoRA rank 32",
	recordedStatus: "succeeded",
	metrics: { validation_loss: 0.412, accuracy: 0.87 },
	command: "python3",
	args: ["train.py", "--data=/work/tickets/data/train.jsonl"],
	files: [
		{
			path: "train.py",
			bytes: 64,
			text: "import torch\n\nprint('training')\n",
		},
		{ path: "configs/large.yaml", bytes: 900_000, text: null },
	],
	ignored: [],
	missing: [],
	changedData: ["data/train.jsonl"],
	hasRemovedKey: false,
	gpus: 1,
	localGpus: 0,
	packages: [
		{ name: "torch", was: "2.8.0", now: "2.9.1" },
		{ name: "peft", was: "0.18.0", now: null },
		{ name: "only-here", was: null, now: "1.0" },
	],
};

const meta = {
	component: OpenResultDialog,
	args: {
		folder: "/Users/you/Downloads/anvil-result",
		projects: [
			{ id: "tickets", name: "tickets" },
			{ id: "notes", name: "notes" },
		],
		projectId: "tickets",
		onProject: fn(),
		result,
		error: null,
		isStarting: false,
		onRefresh: fn(),
		onStart: fn(),
		onClose: fn(),
	},
} satisfies Meta<typeof OpenResultDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const RunsOnlyAfterReading: Story = {
	play: async ({ args }) => {
		const dialog = within(document.body);
		const start = await dialog.findByRole("button", { name: "Start run" });
		await expect(start).toBeDisabled();
		await expect(
			dialog.getByText("2 Python packages are different here"),
		).toBeInTheDocument();
		await userEvent.click(dialog.getByRole("checkbox"));
		await waitFor(() => expect(start).toBeEnabled());
		await userEvent.click(start);
		await expect(args.onStart).toHaveBeenCalledOnce();
	},
};

export const MissingData: Story = {
	args: { result: { ...result, missing: ["data/private.jsonl"] } },
	play: async () => {
		const dialog = within(document.body);
		await dialog.findByText(/data\/private\.jsonl/);
		await expect(dialog.queryByRole("checkbox")).toBeNull();
		await expect(
			dialog.getByRole("button", { name: "Start run" }),
		).toBeDisabled();
	},
};

export const NotAResult: Story = {
	args: {
		result: undefined,
		error:
			"This folder has no result.json. Choose a folder that Anvil exported.",
	},
};

export const NoProject: Story = {
	args: { result: undefined, projects: [], projectId: undefined },
};
