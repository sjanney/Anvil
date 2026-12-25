import type { Meta, StoryObj } from "@storybook/react-vite";
import { DEMO_CODE_PATCH } from "renderer/lib/anvil-demo/fixtures";
import { withPierreWorkerPool } from "renderer/lib/storybook/withPierreWorkerPool";
import { expect, fn, userEvent, within } from "storybook/test";
import {
	LORA_RANK_16_RECORD,
	LORA_RANK_32_RECORD,
} from "../../../../../fixtures";
import { RunCodeView } from "./RunCodeView";

const saved = {
	workspaceId: null,
	commit: null,
	dirty: false,
	snapshot: "a",
};
const RUN = { ...LORA_RANK_16_RECORD, provenance: saved };
const BASELINE = { ...LORA_RANK_32_RECORD, provenance: saved };

const meta = {
	component: RunCodeView,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="fixed inset-0 flex flex-col bg-background pt-2">
				<Story />
			</div>
		),
		withPierreWorkerPool,
	],
	args: {
		run: RUN,
		options: [BASELINE],
		baseline: BASELINE,
		patch: DEMO_CODE_PATCH,
		error: null,
		onChooseBaseline: fn(),
	},
} satisfies Meta<typeof RunCodeView>;
export default meta;

type Story = StoryObj<typeof meta>;

export const CodeChanged: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("1 file changed")).toBeVisible();
		await expect(canvas.getByText("+5")).toBeVisible();
	},
};

export const SetupChanged: Story = {
	args: {
		patch: "",
		run: {
			...RUN,
			spec: { ...RUN.spec, seed: 1 },
			provenance: {
				...saved,
				environment: {
					python: "3.12.8",
					platform: "macOS",
					packages: { torch: "2.9.0" },
				},
			},
		},
		baseline: {
			...BASELINE,
			provenance: {
				...saved,
				environment: {
					python: "3.12.8",
					platform: "macOS",
					packages: { torch: "2.8.0" },
				},
			},
		},
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("Same code, different setup")).toBeVisible();
		await expect(canvas.getByText("2.9.0")).toBeVisible();
	},
};

export const UncommittedFiles: Story = {
	args: {
		patch: "",
		savedFiles: {
			files: [
				{
					path: "data/customer-notes.jsonl",
					change: "new",
					sizeBytes: 482_113,
				},
				{ path: "scripts/clean_rows.py", change: "new", sizeBytes: 1930 },
				{ path: "train.py", change: "changed", sizeBytes: 6204 },
			],
			total: 3,
			totalBytes: 490_247,
		},
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			canvas.getByRole("button", { name: /3 uncommitted files saved/ }),
		);
		await expect(
			await canvas.findByText("data/customer-notes.jsonl"),
		).toBeVisible();
	},
};

export const NoSavedCode: Story = {
	args: { run: { ...RUN, provenance: null }, options: [], baseline: undefined },
};

export const CannotCompare: Story = {
	args: {
		patch: undefined,
		error: "The saved code of one of these runs is not in this repository.",
	},
};
