import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	expect,
	fn,
	screen,
	spyOn,
	userEvent,
	waitFor,
	within,
} from "storybook/test";
import {
	FAILED_RECORD,
	LORA_RANK_16_RECORD,
	LORA_RANK_32_RECORD,
	NOW,
	PROJECT_NAMES,
} from "../../../fixtures";
import { RunComparisonView } from "./RunComparisonView";

const meta = {
	component: RunComparisonView,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="fixed inset-0 bg-background">
				<Story />
			</div>
		),
	],
	args: {
		runs: [LORA_RANK_16_RECORD, LORA_RANK_32_RECORD],
		projectNames: PROJECT_NAMES,
		now: NOW,
		isAskingAgent: false,
		onBack: fn(),
		onOpenRun: fn(),
		onAskAgent: fn(),
	},
} satisfies Meta<typeof RunComparisonView>;
export default meta;

type Story = StoryObj<typeof meta>;

const onComputer = (processor: string, system: string) => ({
	workspaceId: null,
	commit: null,
	dirty: null,
	machine: { system, processor, cores: 12, memoryGiB: 36, gpuDriver: null },
});

export const OnTwoComputers: Story = {
	args: {
		runs: [
			{
				...LORA_RANK_16_RECORD,
				provenance: onComputer("Apple M3 Pro", "macOS 15.1"),
			},
			{
				...LORA_RANK_32_RECORD,
				provenance: onComputer("Apple M3 Pro", "macOS 15.2"),
			},
		],
	},
	play: async ({ canvas }) => {
		const row = canvas.getByRole("rowheader", { name: "Computer" })
			.parentElement as HTMLElement;
		await expect(
			within(row).getByText("Apple M3 Pro, 36 GB, macOS 15.2"),
		).toBeVisible();
	},
};

export const TwoFinishedRuns: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const lossRow = canvas.getByRole("rowheader", { name: "Eval loss" })
			.parentElement as HTMLElement;
		await expect(
			within(lossRow).getByRole("img", { name: "Best" }),
		).toBeVisible();
		await expect(within(lossRow).getByText("1.121")).toBeVisible();
		// The first run is the baseline, so only the second shows a change.
		await expect(within(lossRow).getAllByText(/^[-−]0\.06/)).toHaveLength(1);
		await expect(canvas.getAllByText(/baseline/)).toHaveLength(1);
		await expect(canvas.getByText(/has the best result/)).toBeVisible();
		await expect(
			canvas.getByRole("rowheader", { name: "--rank" }),
		).toBeVisible();
	},
};

export const WithFailedRun: Story = {
	args: { runs: [LORA_RANK_16_RECORD, LORA_RANK_32_RECORD, FAILED_RECORD] },
};

export const CopiesTheTable: Story = {
	play: async ({ canvas }) => {
		const write = spyOn(navigator.clipboard, "writeText").mockResolvedValue();
		await userEvent.click(canvas.getByRole("button", { name: "Copy table" }));
		await userEvent.click(
			await screen.findByRole("menuitem", { name: "Copy as CSV" }),
		);
		await waitFor(() =>
			expect(write).toHaveBeenCalledWith(
				expect.stringMatching(/^run,status,.*rank.*eval_loss.*\n/),
			),
		);
		await expect(
			await canvas.findByRole("button", { name: "Copied" }),
		).toBeVisible();
	},
};
