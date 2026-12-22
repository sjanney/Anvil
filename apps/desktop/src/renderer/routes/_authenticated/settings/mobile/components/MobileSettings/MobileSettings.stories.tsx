import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryCloudTrpcProvider } from "renderer/lib/storybook/StoryCloudTrpcProvider";
import { StoryElectronTrpcProvider } from "renderer/lib/storybook/StoryElectronTrpcProvider";
import { expect, waitFor, within } from "storybook/test";
import { MobileSettings } from "./MobileSettings";

const STORY_ORGANIZATION_ID = "story-organization";

function withPlan(plan?: "pro" | "free") {
	return (Story: () => React.ReactNode) => (
		<StoryCloudTrpcProvider
			answers={
				plan
					? {
							"billing.activePlan": () => ({
								organizationId: STORY_ORGANIZATION_ID,
								plan,
								status: "active",
							}),
						}
					: {}
			}
		>
			<StoryElectronTrpcProvider
				answers={{ "settings.getExposeHostServiceViaRelay": () => false }}
			>
				<Story />
			</StoryElectronTrpcProvider>
		</StoryCloudTrpcProvider>
	);
}

const meta = {
	component: MobileSettings,
} satisfies Meta<typeof MobileSettings>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Pro: Story = {
	decorators: [withPlan("pro")],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(
			await canvas.findByText("Install on your phone"),
		).toBeVisible();
		await waitFor(() => expect(canvas.getByRole("switch")).toBeEnabled());
	},
};

// ANVIL: every organization is on the Pro plan, so the upgrade view never shows.
export const WithoutPaidPlan: Story = {
	decorators: [withPlan("free")],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(
			await canvas.findByText("Install on your phone"),
		).toBeVisible();
		await expect(
			canvas.queryByRole("button", { name: "Upgrade to Pro" }),
		).toBeNull();
	},
};
