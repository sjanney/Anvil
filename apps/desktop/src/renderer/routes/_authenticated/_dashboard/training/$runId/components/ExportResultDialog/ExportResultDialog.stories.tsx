import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { ExportResultDialog } from "./ExportResultDialog";

const meta = {
	component: ExportResultDialog,
	args: {
		runName: "Qwen 4B · LoRA rank 32",
		result: {
			files: [
				{ path: "README.md", bytes: 1840 },
				{ path: "result.json", bytes: 5210 },
				{ path: "requirements.txt", bytes: 730 },
				{ path: "code/train.py", bytes: 9120 },
			],
			leftOut: [
				{ path: "data/tickets.jsonl", reason: "not-code" },
				{ path: "configs/secrets.yaml", reason: "maybe-secret" },
			],
			hasCode: true,
		},
		error: null,
		isExporting: false,
		onExport: fn(),
		onClose: fn(),
	},
} satisfies Meta<typeof ExportResultDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const ShowsEveryFile: Story = {
	play: async ({ args }) => {
		const dialog = within(document.body);
		await waitFor(() =>
			expect(dialog.getByText("4 files in the folder")).toBeVisible(),
		);
		await expect(
			dialog.getByText("configs/secrets.yaml").closest("li"),
		).toHaveTextContent("Can hold a key");
		await userEvent.click(
			dialog.getByRole("button", { name: "Export and open folder" }),
		);
		await expect(args.onExport).toHaveBeenCalledOnce();
	},
};

export const Loading: Story = {
	args: { result: undefined },
	play: async () => {
		await expect(
			await within(document.body).findByRole("button", {
				name: "Export and open folder",
			}),
		).toBeDisabled();
	},
};

export const NoCode: Story = {
	args: {
		result: {
			files: [{ path: "README.md", bytes: 900 }],
			leftOut: [],
			hasCode: false,
		},
	},
};
