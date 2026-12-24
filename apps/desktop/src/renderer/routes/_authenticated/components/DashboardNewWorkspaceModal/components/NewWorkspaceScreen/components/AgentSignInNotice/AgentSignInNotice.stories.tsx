import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { AgentSignInNotice } from "./AgentSignInNotice";

const meta = {
	component: AgentSignInNotice,
	args: {
		agent: "claude",
		missing: "sign-in",
		step: null,
		onStepChange: fn(),
		onSkip: fn(),
	},
	decorators: [
		(Story) => (
			<div className="w-[45rem] max-w-full p-6">
				<Story />
				<div className="relative h-26 rounded-2xl bg-card ring-1 ring-border" />
			</div>
		),
	],
} satisfies Meta<typeof AgentSignInNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SignIn: Story = {
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Sign in" }));
		await expect(args.onStepChange).toHaveBeenCalledWith("sign-in");
		await userEvent.click(
			canvas.getByRole("button", { name: "I use an API key" }),
		);
		await expect(args.onSkip).toHaveBeenCalled();
	},
};

export const Install: Story = {
	args: { agent: "codex", missing: "install" },
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Install" }));
		await expect(args.onStepChange).toHaveBeenCalledWith("install");
	},
};

export const Ready: Story = {
	args: { missing: null },
	play: async ({ canvas }) => {
		await expect(canvas.queryByRole("button")).not.toBeInTheDocument();
	},
};
