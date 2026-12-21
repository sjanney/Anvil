import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryElectronTrpcProvider } from "renderer/lib/storybook/StoryElectronTrpcProvider";
import { expect, within } from "storybook/test";
import { OnboardingHelpLinks } from "./OnboardingHelpLinks";

const meta = {
	component: OnboardingHelpLinks,
	decorators: [
		(Story) => (
			<StoryElectronTrpcProvider answers={{}}>
				<Story />
			</StoryElectronTrpcProvider>
		),
	],
} satisfies Meta<typeof OnboardingHelpLinks>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByRole("button", { name: "Sign out" }),
		).toBeVisible();
	},
};
