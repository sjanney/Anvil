import type { Meta, StoryObj } from "@storybook/react-vite";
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
		onLaunch: fn(),
		onAskAgent: fn(),
	},
} satisfies Meta<typeof NewRunDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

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
