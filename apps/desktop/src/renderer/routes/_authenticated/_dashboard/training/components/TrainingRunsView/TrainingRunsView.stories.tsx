import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { expect, fn, userEvent, within } from "storybook/test";
import { NOW, PROJECT_NAMES, RUNS } from "../../fixtures";
import { TrainingRunsView } from "./TrainingRunsView";

const meta = {
	component: TrainingRunsView,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<StoryRouter initialPath="/training">
				<div className="fixed inset-0 overflow-auto bg-background">
					<Story />
				</div>
			</StoryRouter>
		),
	],
	args: {
		runs: RUNS,
		projectNames: PROJECT_NAMES,
		now: NOW,
		isLoading: false,
		errorMessage: null,
		onRetry: fn(),
		onOpenRun: fn(),
		onNewRun: fn(),
		onAskAgent: fn(),
		onCompare: fn(),
	},
} satisfies Meta<typeof TrainingRunsView>;
export default meta;

type Story = StoryObj<typeof meta>;

export const WithRuns: Story = {
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			canvas.getByRole("button", { name: /TinyStories 15M from scratch/ }),
		);
		await expect(args.onOpenRun).toHaveBeenCalledWith(RUNS[2]?.id);
	},
};

export const FilteredToFailed: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			canvas.getByRole("tab", { name: /Failed or stopped/ }),
		);
		await expect(
			canvas.getByText("Llama 3.2 3B · LoRA on support tickets"),
		).toBeVisible();
		await expect(
			canvas.queryByText("TinyStories 15M from scratch"),
		).not.toBeInTheDocument();
	},
};

export const SearchWithNoMatch: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.type(
			canvas.getByRole("searchbox", { name: "Search runs" }),
			"mistral",
		);
		await expect(canvas.getByText("No matching runs")).toBeVisible();
	},
};

export const SelectedToCompare: Story = {
	play: async ({ canvasElement, args }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			canvas.getByRole("checkbox", {
				name: "Select Llama 3.2 3B · LoRA on support tickets",
			}),
		);
		await expect(
			canvas.getByRole("button", { name: "Compare" }),
		).toBeDisabled();
		await userEvent.click(
			canvas.getByRole("checkbox", {
				name: "Select TinyStories 15M from scratch",
			}),
		);
		await userEvent.click(canvas.getByRole("button", { name: "Compare" }));
		await expect(args.onCompare).toHaveBeenCalledWith([
			RUNS[3]?.id,
			RUNS[2]?.id,
		]);
	},
};

export const Empty: Story = {
	args: { runs: [] },
	play: async ({ canvasElement, args }) => {
		await userEvent.click(
			within(canvasElement).getByRole("button", {
				name: /Fine-tune with LoRA/,
			}),
		);
		await expect(args.onAskAgent).toHaveBeenCalledWith(
			expect.stringContaining("LoRA"),
		);
	},
};

export const Loading: Story = {
	args: { isLoading: true },
};

export const GroupedByExperiment: Story = {
	args: {
		runs: RUNS.map((run, index) => ({
			...run,
			experimentId: index === 0 || index === 3 ? "exp" : null,
		})),
		experiments: new Map([["exp", "Lower the validation loss"]]),
		onOpenExperiment: fn(),
	},
	play: async ({ canvas, args }) => {
		await userEvent.click(
			canvas.getByRole("button", { name: /Lower the validation loss/ }),
		);
		await expect(args.onOpenExperiment).toHaveBeenCalledWith("exp");
	},
};

export const LoadError: Story = {
	args: {
		errorMessage: "Training runs require a local macOS or Linux host.",
	},
};

export const FilteredToProject: Story = {
	args: { initialProjectId: "proj-tiny" },
	play: async ({ canvas }) => {
		await expect(
			canvas.getByRole("combobox", { name: "Project" }),
		).toHaveTextContent(PROJECT_NAMES.get("proj-tiny") ?? "");
		await expect(
			canvas.getByRole("button", { name: "TinyStories 15M from scratch" }),
		).toBeVisible();
		await expect(
			canvas.queryByRole("button", { name: /LoRA rank 32/ }),
		).not.toBeInTheDocument();
	},
};
