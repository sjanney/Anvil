import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { LocalHostServiceContext } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { NavigationRail } from "./NavigationRail";

const NO_HOST = {
	machineId: "machine-1",
	activeHostUrl: null,
	activeOrganizationId: "org-1",
	activeOrganizationName: "Personal",
	hostServiceStatus: "stopped" as const,
	waitForHostReady: async () => null,
};

const meta = {
	component: NavigationRail,
	decorators: [
		(Story) => (
			<StoryRouter>
				<LocalHostServiceContext.Provider value={NO_HOST}>
					<div className="flex h-[640px] w-64 bg-sidebar">
						<Story />
					</div>
				</LocalHostServiceContext.Provider>
			</StoryRouter>
		),
	],
} satisfies Meta<typeof NavigationRail>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Automations and Pages need a hosted service, so the menu leaves them out. */
export const MoreMenu: Story = {
	args: { expanded: true },
	play: async ({ canvasElement }) => {
		await userEvent.click(
			await within(canvasElement).findByRole("button", { name: "More" }),
		);
		const shown = await screen.findByText("Pull requests");
		await waitFor(() => expect(shown).toBeVisible());
		await expect(screen.queryByText("Automations")).toBeNull();
		await expect(screen.queryByText("Pages")).toBeNull();
	},
};
