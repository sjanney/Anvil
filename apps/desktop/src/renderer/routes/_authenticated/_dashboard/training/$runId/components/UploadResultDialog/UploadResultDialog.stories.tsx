import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { UploadResultDialog } from "./UploadResultDialog";

const plan = {
	account: { name: "sam" },
	files: [
		{ path: "README.md", bytes: 1840 },
		{ path: "result.json", bytes: 5210 },
		{ path: "code/train.py", bytes: 9120 },
	],
	leftOut: [{ path: "data/tickets.jsonl", reason: "not-code" as const }],
	checkpoints: [
		{
			name: "step-200",
			files: [
				{ path: "adapter_config.json", bytes: 700 },
				{ path: "adapter_model.safetensors", bytes: 132_000_000 },
			],
		},
	],
};

const meta = {
	component: UploadResultDialog,
	args: {
		runName: "Qwen 4B · LoRA rank 32",
		plan,
		state: null,
		error: null,
		isStarting: false,
		onUpload: fn(),
		onCancelUpload: fn(),
		onRefresh: fn(),
		onClose: fn(),
	},
} satisfies Meta<typeof UploadResultDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const ShowsEveryFile: Story = {
	play: async ({ args }) => {
		const dialog = within(document.body);
		await dialog.findByText("5 files to upload");
		const name = dialog.getByLabelText("Repository");
		await expect(name).toHaveValue("Qwen-4B-LoRA-rank-32");
		const upload = dialog.getByRole("button", { name: "Upload" });
		await userEvent.clear(name);
		await userEvent.type(name, "a/b");
		await expect(upload).toBeDisabled();
		await userEvent.clear(name);
		await userEvent.type(name, "tickets");
		await userEvent.click(upload);
		await expect(args.onUpload).toHaveBeenCalledWith({
			account: "sam",
			name: "tickets",
			checkpoint: "step-200",
		});
	},
};

export const SignedOut: Story = {
	args: { plan: { ...plan, account: { problem: "signed-out" } } },
	play: async () => {
		const dialog = within(document.body);
		await expect(await dialog.findByRole("alert")).toHaveTextContent(
			"hf auth login",
		);
		await expect(dialog.queryByRole("button", { name: "Upload" })).toBeNull();
	},
};

export const Uploading: Story = {
	args: { state: { status: "uploading", repo: "sam/tickets" } },
};

export const Uploaded: Story = {
	args: { state: { status: "uploaded", repo: "sam/tickets" } },
	play: async () => {
		await expect(
			await within(document.body).findByRole("link", {
				name: "Open on Hugging Face",
			}),
		).toHaveAttribute("href", "https://huggingface.co/sam/tickets");
	},
};

export const NameIsTaken: Story = {
	args: { state: { status: "failed", problem: "not-empty" } },
};
