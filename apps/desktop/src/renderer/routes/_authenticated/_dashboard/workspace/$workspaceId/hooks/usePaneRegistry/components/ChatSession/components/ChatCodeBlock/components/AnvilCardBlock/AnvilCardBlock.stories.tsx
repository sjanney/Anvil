import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChatMarkdown } from "@superset/chat-ui/ChatMarkdown";
import { demoRunId } from "renderer/lib/anvil-demo/fixtures";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";
import { StoryRouter } from "renderer/lib/storybook/StoryRouter";
import { LocalHostServiceContext } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { useChatQuoteTarget } from "../../../../../../stores/chatQuoteStore";
import { AnvilCardPaneProvider } from "../../../../providers/AnvilCardPaneProvider";
import { ChatPaneActionsProvider } from "../../../../providers/ChatPaneActionsProvider";
import { MessageScopeProvider } from "../../../../providers/MessageScopeProvider";
import { ChatCodeBlock } from "../../ChatCodeBlock";

const SESSION = "story-session";
const LOCAL_HOST = {
	machineId: "story-machine",
	activeHostUrl: null,
	activeOrganizationId: "story-organization",
	activeOrganizationName: "Acme",
	hostServiceStatus: "stopped" as const,
	waitForHostReady: async () => null,
};
const quote = fn();
const openPane = fn();

const fence = (card: unknown) =>
	`\`\`\`anvil-card\n${typeof card === "string" ? card : JSON.stringify(card)}\n\`\`\`\n`;

function Reply({
	card,
	scope = "message-1",
}: {
	card: unknown;
	scope?: string;
}) {
	useChatQuoteTarget(SESSION, quote);
	return (
		<LocalHostServiceContext.Provider value={LOCAL_HOST}>
			<StoryRouter>
				<ChatPaneActionsProvider sessionId={SESSION} workspaceId="story">
					<AnvilCardPaneProvider value={openPane}>
						<MessageScopeProvider value={scope}>
							<ChatMarkdown complete components={{ code: ChatCodeBlock }}>
								{fence(card)}
							</ChatMarkdown>
						</MessageScopeProvider>
					</AnvilCardPaneProvider>
				</ChatPaneActionsProvider>
			</StoryRouter>
		</LocalHostServiceContext.Provider>
	);
}

const meta = {
	component: Reply,
	decorators: [
		(Story) => (
			<div className="max-w-3xl p-6">
				<Story />
			</div>
		),
	],
	beforeEach: () => {
		useAnvilDemoStore.getState().enable();
		return () => useAnvilDemoStore.getState().disable();
	},
} satisfies Meta<typeof Reply>;
export default meta;
type Story = StoryObj<typeof meta>;

const ranks = ["rank-16", "rank-32"].map(demoRunId);

export const Compare: Story = {
	args: { card: { card: "compare", runs: ranks } },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			await canvas.findByRole("button", { name: /Ask about step/ }),
		);
		await expect(quote.mock.lastCall?.[0]).toContain(ranks[0]);
		await userEvent.click(
			canvas.getByRole("button", { name: "Open beside the chat" }),
		);
		await expect(openPane.mock.lastCall?.[0]).toMatchObject({
			scope: "message-1",
			chatSessionId: SESSION,
		});
	},
};

export const PlanStartsOnce: Story = {
	args: { card: { card: "plan", runs: ranks, seeds: 2 } },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const before = useAnvilDemoStore.getState().demo?.runs.length ?? 0;
		await userEvent.dblClick(
			await canvas.findByRole("button", { name: "Start 4 runs" }),
		);
		await canvas.findByText("4 of 4 runs completed");
		await expect(useAnvilDemoStore.getState().demo?.runs).toHaveLength(
			before + 4,
		);
	},
};

export const Answers: Story = {
	args: {
		card: {
			card: "answers",
			run: demoRunId("adapter-eval"),
			against: demoRunId("base-eval"),
			dataset: "data/train.jsonl",
		},
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(
			await canvas.findByRole("button", { name: /refund did not arrive/ }),
		);
		await userEvent.click(
			canvas.getByRole("button", { name: "Find similar training examples" }),
		);
		await expect(openPane.mock.lastCall?.[0].source).toContain(
			'"card": "dataset"',
		);
	},
};

export const Dataset: Story = {
	args: { card: { card: "dataset", file: "data/train.jsonl" } },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.type(await canvas.findByRole("searchbox"), "refund");
		await waitFor(() =>
			expect(canvas.getAllByRole("listitem")).toHaveLength(2),
		);
	},
};

export const UserMessageStaysCode: Story = {
	args: { card: { card: "plan", runs: ranks }, scope: "" },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(
			canvas.getByRole("button", { name: "Copy code" }),
		).toBeVisible();
		await expect(canvas.queryByRole("button", { name: /Start/ })).toBeNull();
	},
};

export const InvalidCardStaysCode: Story = {
	args: { card: '{ "card": "compare", "runs": ["rank-16"] }' },
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByRole("button", { name: "Copy code" }),
		).toBeVisible();
	},
};
