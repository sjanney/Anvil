import type { Meta, StoryObj } from "@storybook/react-vite";
import { useQueryClient } from "@tanstack/react-query";
import type { ContextType, ReactNode } from "react";
import { StoryElectronTrpcProvider } from "renderer/lib/storybook/StoryElectronTrpcProvider";
import { LocalHostServiceContext } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { expect, fn } from "storybook/test";
import { TrainingAgentConnection } from "./TrainingAgentConnection";

const HOST_URL = "http://127.0.0.1:51741";
const localHost = {
	machineId: "story-machine",
	activeHostUrl: HOST_URL,
	activeOrganizationId: "story-organization",
	activeOrganizationName: "Anvil",
	hostServiceStatus: "running",
	waitForHostReady: async () => HOST_URL,
} satisfies ContextType<typeof LocalHostServiceContext>;

function SignInFixture({
	signedIn,
	children,
}: {
	signedIn: boolean;
	children: ReactNode;
}) {
	const client = useQueryClient();
	if (!client.getQueryData(["host-usage-logins", HOST_URL])) {
		client.setQueryData(["host-usage-logins", HOST_URL], {
			homeDir: "/Users/alex",
			claudeDefaultFingerprint: null,
			claudeDefaultSignedIn: signedIn,
			claudeDefaultEmail: signedIn ? "alex@example.com" : null,
			claude: [],
			codex: [],
		});
		client.setQueryData(["host-agent-router", "accounts", HOST_URL], {
			accounts: [],
			localDefaultAgents: [],
		});
	}
	return (
		<LocalHostServiceContext.Provider value={localHost}>
			{children}
		</LocalHostServiceContext.Provider>
	);
}

const meta = {
	component: TrainingAgentConnection,
	args: { agent: "claude", onSelect: fn() },
	decorators: [
		(Story, { parameters }) => (
			<StoryElectronTrpcProvider
				answers={{
					"codingAgents.status": () => ({ installed: parameters.installed }),
				}}
			>
				<SignInFixture signedIn={parameters.signedIn === true}>
					<div className="w-80">
						<Story />
					</div>
				</SignInFixture>
			</StoryElectronTrpcProvider>
		),
	],
} satisfies Meta<typeof TrainingAgentConnection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Install: Story = {
	parameters: { installed: false },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("button", { name: "Install" }),
		).toBeEnabled();
	},
};

export const SignIn: Story = {
	parameters: { installed: true },
	play: async ({ canvas }) => {
		await expect(
			await canvas.findByRole("button", { name: "Sign in" }),
		).toBeEnabled();
	},
};

export const Connected: Story = {
	parameters: { installed: true, signedIn: true },
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(
			await canvas.findByRole("button", { name: "Select" }),
		);
		await expect(args.onSelect).toHaveBeenCalledWith("claude");
	},
};

export const ActiveConnection: Story = {
	args: { selected: true },
	parameters: { installed: true, signedIn: true },
	play: async ({ canvas }) => {
		await expect(await canvas.findByText("Connected")).toBeVisible();
		await expect(
			canvas.queryByRole("button", { name: "Select" }),
		).not.toBeInTheDocument();
	},
};
