import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentType } from "react";
import { StoryCloudTrpcProvider } from "renderer/lib/storybook/StoryCloudTrpcProvider";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { OrganizationDropdown } from "./OrganizationDropdown";

function withOrganizations(names: string[]) {
	const answers = {
		"organization.list": () =>
			names.map((name, index) => ({ id: `org-${index}`, name, logo: null })),
	};
	return (Story: ComponentType) => (
		<StoryRouter>
			<StoryCloudTrpcProvider answers={answers}>
				<div className="w-72 p-6">
					<Story />
				</div>
			</StoryCloudTrpcProvider>
		</StoryRouter>
	);
}

const meta = {
	component: OrganizationDropdown,
	args: { variant: "expanded" },
} satisfies Meta<typeof OrganizationDropdown>;

export default meta;
type Story = StoryObj<typeof meta>;

/** One local account: nothing about members or other organizations. */
export const LocalAccount: Story = {
	decorators: [withOrganizations(["Personal"])],
	play: async ({ canvasElement }) => {
		await userEvent.click(await within(canvasElement).findByRole("button"));
		const shown = await screen.findByText("New window");
		await waitFor(() => expect(shown).toBeVisible());
		await expect(screen.queryByText("Manage members")).toBeNull();
		await expect(screen.queryByText("Switch organization")).toBeNull();
	},
};

/** A person who made a second organization earlier can still reach both. */
export const TwoOrganizations: Story = {
	decorators: [withOrganizations(["Personal", "Northwind Labs"])],
	play: async ({ canvasElement }) => {
		await userEvent.click(await within(canvasElement).findByRole("button"));
		await userEvent.click(await screen.findByText("Switch organization"));
		const shown = await screen.findByText("Northwind Labs");
		await waitFor(() => expect(shown).toBeVisible());
		await expect(screen.queryByText("Create organization")).toBeNull();
	},
};
