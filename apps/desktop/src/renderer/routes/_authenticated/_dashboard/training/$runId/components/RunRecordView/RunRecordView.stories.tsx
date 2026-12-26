import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { useTrainingExplanationsStore } from "renderer/stores/training-explanations";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import {
	COMPLETED_RECORD,
	FAILED_RECORD,
	LORA_RANK_16_RECORD,
	NOW,
	RUNNING_RECORD,
} from "../../../fixtures";
import { RunRecordView } from "./RunRecordView";

const meta = {
	component: RunRecordView,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<StoryRouter initialPath="/training/run">
				<div className="fixed inset-0 bg-background">
					<Story />
				</div>
			</StoryRouter>
		),
	],
	args: {
		run: RUNNING_RECORD,
		projectName: "support-bot",
		now: NOW,
		isCanceling: false,
		isRelaunching: false,
		isAskingAgent: false,
		onBack: fn(),
		onCancel: fn(),
		isSavingNote: false,
		onRelaunch: fn(),
		onChange: fn(),
		onSaveNote: fn(async () => {}),
		onAskAgent: fn(),
		onOpenFolder: fn(),
		onDelete: fn(),
	},
} satisfies Meta<typeof RunRecordView>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Running: Story = {
	play: async ({ canvasElement, args }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Cancel run" }),
		);
		await expect(args.onCancel).toHaveBeenCalledOnce();
	},
};

export const Completed: Story = {
	args: { run: COMPLETED_RECORD, projectName: "tiny-stories" },
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await waitFor(() => expect(canvas.getByText("412M")).toBeVisible());
		await userEvent.click(canvas.getByRole("button", { name: "Run again" }));
		await expect(args.onRelaunch).toHaveBeenCalledWith({ from: "start" });
		await expect(
			canvas.queryByRole("button", { name: "Cancel run" }),
		).not.toBeInTheDocument();
		await userEvent.click(canvas.getByRole("tab", { name: "Checkpoints" }));
		await expect(canvas.getAllByRole("link", { name: "Try it" })).toHaveLength(
			3,
		);
	},
};

export const CreateBranch: Story = {
	args: {
		run: {
			...COMPLETED_RECORD,
			provenance: {
				workspaceId: null,
				commit: null,
				dirty: null,
				snapshot: "abc",
			},
		},
		onCreateBranch: fn(),
	},
	play: async ({ canvas, args }) => {
		await userEvent.click(
			canvas.getByRole("button", { name: "More run actions" }),
		);
		await userEvent.click(
			await within(document.body).findByRole("menuitem", {
				name: "Create branch",
			}),
		);
		await expect(args.onCreateBranch).toHaveBeenCalledOnce();
	},
};

export const WaitingForDisk: Story = {
	args: {
		run: {
			...RUNNING_RECORD,
			status: "queued",
			startedAt: null,
			logTail: "",
			artifacts: { ...RUNNING_RECORD.artifacts, checkpoints: [] },
		},
		wait: {
			reason: "disk",
			neededBytes: 10 * 1024 ** 3,
			freeBytes: 4 * 1024 ** 3,
		},
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText(/of free disk space/)).toBeVisible();
	},
};

export const StoppedWithCheckpoint: Story = {
	args: { run: { ...RUNNING_RECORD, status: "interrupted" } },
	play: async ({ canvas, args }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Resume" }));
		await expect(args.onRelaunch).toHaveBeenCalledWith({ from: "checkpoint" });
	},
};

export const Failed: Story = {
	args: { run: FAILED_RECORD },
	play: async ({ canvasElement, args }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", { name: "Fix and rerun" }),
		);
		await expect(args.onAskAgent).toHaveBeenCalledOnce();
		await expect(
			within(canvasElement).getAllByText(/CUDA out of memory/),
		).toHaveLength(1);
	},
};

export const RecipeScript: Story = {
	args: {
		run: {
			...LORA_RANK_16_RECORD,
			spec: {
				...LORA_RANK_16_RECORD.spec,
				args: ["-u", "-c", "import torch\ntrain()", "--steps=200"],
			},
		},
	},
	play: async ({ canvas }) => {
		await expect(canvas.queryByText(/import torch/)).not.toBeInTheDocument();
		await userEvent.click(
			canvas.getByRole("button", { name: "Show full script" }),
		);
		await expect(canvas.getByText(/import torch/)).toBeVisible();
	},
};

const check = (step: number, loss: number, validation_loss: number) => ({
	step,
	values: { loss, validation_loss },
});

export const Overfitting: Story = {
	args: {
		run: {
			...LORA_RANK_16_RECORD,
			hypothesis: "Train longer to see if the loss still falls",
			progress: {
				samples: [
					check(100, 1.4, 1.42),
					check(200, 1.1, 1.2),
					check(300, 0.9, 1.15),
					check(400, 0.7, 1.24),
				],
				checkpoints: [],
			},
			artifacts: {
				...LORA_RANK_16_RECORD.artifacts,
				checkpoints: ["step-200", "step-300", "step-400"],
			},
		},
		previousBests: { eval_loss: 1.25 },
	},
	play: async ({ args, canvas }) => {
		await expect(canvas.getByText(/best at step 300/)).toBeVisible();
		await expect(canvas.getByText(/not proven yet/)).toBeVisible();
		await expect(canvas.getByText(/Try to stop near it/)).toBeVisible();
		await waitFor(() =>
			expect(canvas.getByText("Best: 1.15")).toBeInTheDocument(),
		);
		await userEvent.click(
			canvas.getByRole("button", { name: "Change and run" }),
		);
		await expect(args.onChange).toHaveBeenCalledOnce();
		await userEvent.click(canvas.getByRole("tab", { name: "Checkpoints" }));
		await expect(canvas.getByText("step-300").closest("li")).toHaveTextContent(
			"Best",
		);
	},
};

export const ExplainsAWord: Story = {
	args: { ...Overfitting.args },
	play: async ({ canvas }) => {
		await userEvent.click(
			await canvas.findByRole("button", {
				name: "What does “Overfitting” mean?",
			}),
		);
		await waitFor(() =>
			expect(
				within(document.body).getByText(/memorizes its training rows/),
			).toBeVisible(),
		);
	},
};

export const WithoutExplanations: Story = {
	args: { ...Overfitting.args },
	beforeEach: () => {
		useTrainingExplanationsStore.setState({ shown: false });
		return () => useTrainingExplanationsStore.setState({ shown: true });
	},
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByText(/That is a sign of overfitting/),
		).toBeVisible();
		await expect(
			canvas.queryByRole("button", { name: /^What does/ }),
		).not.toBeInTheDocument();
	},
};

export const RowsLeftOut: Story = {
	args: {
		run: {
			...LORA_RANK_16_RECORD,
			progress: {
				samples: [],
				checkpoints: [],
				dataReport: {
					used: 900,
					held_out: 100,
					skipped: { too_long: 12, empty_content: 3 },
					model: {
						id: "HuggingFaceTB/SmolLM2-135M-Instruct",
						revision: "12fd25f77366fa6b3b4b768ec3050bf629380bac",
					},
				},
			},
		},
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText("Data rows")).toBeVisible();
		await expect(canvas.getByText("15")).toBeVisible();
	},
};

export const CloseToTheBest: Story = {
	args: {
		run: {
			...LORA_RANK_16_RECORD,
			artifacts: {
				...LORA_RANK_16_RECORD.artifacts,
				metrics: { validation_loss: 0.46604 },
			},
		},
		previousBests: { validation_loss: 0.4661 },
	},
	play: async ({ canvas }) => {
		await expect(
			canvas.getByText("About the same as the best earlier run"),
		).toBeVisible();
	},
};

export const SameAsTheBest: Story = {
	args: {
		run: {
			...LORA_RANK_16_RECORD,
			artifacts: {
				...LORA_RANK_16_RECORD.artifacts,
				metrics: { validation_loss: 0.4661 },
			},
		},
		previousBests: { validation_loss: 0.4661 },
	},
	play: async ({ canvas }) => {
		const result = canvas.getAllByText("Validation loss")[0]?.parentElement;
		await expect(result).toHaveTextContent(/^Validation loss0\.4661$/);
	},
};

export const HintsForTheNextRun: Story = {
	args: {
		run: {
			...LORA_RANK_16_RECORD,
			progress: {
				samples: [
					check(100, 1.4, 1.62),
					check(200, 1.1, 1.4),
					check(300, 0.9, 1.25),
					check(400, 0.7, 1.12),
				],
				checkpoints: [],
				dataReport: { used: 180, held_out: 20, skipped: { too_long: 60 } },
			},
		},
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText("Before the next run")).toBeVisible();
		await expect(canvas.getByText(/Only 20 rows/)).toBeVisible();
		await expect(canvas.getByText(/23% of the rows/)).toBeVisible();
		await expect(canvas.getByText(/still falling at the end/)).toBeVisible();
	},
};

export const EditNote: Story = {
	args: { run: LORA_RANK_16_RECORD },
	play: async ({ canvas, args }) => {
		await userEvent.click(
			canvas.getByRole("button", { name: "What did this run show?" }),
		);
		const field = canvas.getByRole("textbox", { name: "Learned" });
		await expect(field).toHaveFocus();
		await userEvent.type(field, "Rank 16 is enough{Enter}");
		await expect(args.onSaveNote).toHaveBeenCalledWith(
			"conclusion",
			"Rank 16 is enough",
		);
		await waitFor(() => expect(field).not.toBeInTheDocument());
	},
};

export const LostContact: Story = {
	args: {
		run: {
			...RUNNING_RECORD,
			place: { kind: "ssh", machineId: "0b8f6a52-1f0d-4d3c-9a57-6b0a2f0e8c11" },
			startedBy: "user",
			contactLostAt: Date.UTC(2026, 11, 22, 11, 46),
		},
		placeName: "old-server",
	},
	play: async ({ canvas }) => {
		await expect(await canvas.findByRole("status")).toHaveTextContent(
			"it may still be training",
		);
		await expect(canvas.queryByText("Failed")).not.toBeInTheDocument();
	},
};

export const LostWhileCanceling: Story = {
	args: {
		run: {
			...RUNNING_RECORD,
			status: "canceling",
			place: { kind: "ssh", machineId: "0b8f6a52-1f0d-4d3c-9a57-6b0a2f0e8c11" },
			contactLostAt: Date.UTC(2026, 11, 22, 11, 46),
		},
		placeName: "old-server",
		onGiveUp: fn(),
	},
	play: async ({ args, canvas }) => {
		await userEvent.click(
			await canvas.findByRole("button", { name: "Stop waiting" }),
		);
		await expect(args.onGiveUp).toHaveBeenCalled();
	},
};

export const RentedGpu: Story = {
	args: {
		run: {
			...COMPLETED_RECORD,
			place: {
				kind: "provider",
				provider: "runpod",
				gpuType: "NVIDIA A100",
			},
			startedBy: "agent",
		},
		placeName: "Runpod, A100",
		cost: { usd: 1.2, isEstimate: true },
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("button", { name: "Run again" });
		await expect(canvas.queryByRole("link")).not.toBeInTheDocument();
		// The number at the top must not look like a final bill.
		await expect(canvas.getByText("$1.20").parentElement).toHaveTextContent(
			"estimate",
		);
	},
};

export const DeployOnBaseten: Story = {
	args: {
		run: {
			...COMPLETED_RECORD,
			place: { kind: "provider", provider: "baseten", gpuType: "H100" },
			remoteId: "proj1/job1",
			startedBy: "user",
		},
		placeName: "Baseten, H100",
		cost: { usd: 0.96, isEstimate: true },
	},
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("link", { name: "Deploy on Baseten" }),
		).toHaveAttribute(
			"href",
			"https://app.baseten.co/training/proj1/logs/job1",
		);
	},
};
