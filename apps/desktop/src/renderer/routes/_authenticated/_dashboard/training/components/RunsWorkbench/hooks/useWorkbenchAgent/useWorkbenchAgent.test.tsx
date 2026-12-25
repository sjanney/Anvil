import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import {
	settle,
	startTestHost,
} from "renderer/lib/anvil-demo/fixtures/testHost";
import { useWorkbenchStore } from "../../../../stores/workbenchStore";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useState } = await import("react");
const sessions = await import("renderer/hooks/useCreateAgentSession");
const hostWorkspaces = await import(
	"renderer/routes/_authenticated/providers/HostWorkspacesProvider"
);
const trainingChat = await import("../../../../hooks/useStartTrainingChat");
const { useWorkbenchAgent } = await import("./useWorkbenchAgent");

let host: ReturnType<typeof startTestHost>;
let asked: string[] = [];
let workspaces: { id: string }[] = [];
let finish = (_: boolean) => {};
let spies: { mockRestore: () => void }[] = [];

beforeEach(() => {
	asked = [];
	workspaces = [];
	useWorkbenchStore.setState({ chats: {} });
	host = startTestHost();
	spies = [
		spyOn(hostWorkspaces, "useHostWorkspaces").mockImplementation(
			() => ({ workspaces }) as never,
		),
		spyOn(trainingChat, "useStartTrainingChat").mockReturnValue(() => {}),
		spyOn(sessions, "useCreateAgentSession").mockImplementation(() => {
			const [isPending, setPending] = useState(false);
			return {
				isPending,
				createSession: async (prompt, options) => {
					asked.push(prompt);
					setPending(true);
					options?.onStarted?.(`chat-${asked.length}`);
					const isStarted = await new Promise<boolean>((resolve) => {
						finish = resolve;
					});
					setPending(false);
					return isStarted;
				},
			};
		}),
	];
});
afterEach(() => {
	cleanup();
	for (const spy of spies) spy.mockRestore();
	host.restore();
	useWorkbenchStore.setState({ chats: {} });
});

const show = () =>
	renderHook(
		({ pageKey }) =>
			useWorkbenchAgent({
				pageKey,
				workspaceId: null,
				run: null,
				experiment: null,
				comparedRuns: [],
				hasRoom: true,
			}),
		{ ...host, initialProps: { pageKey: "/training/a" } },
	);

test("a chat that could not start gives the question box back", async () => {
	const { result } = show();
	act(() => result.current.context.ask("Why?"));
	expect(result.current.pane.isStarting).toBe(true);
	finish(false);
	await act(settle);
	expect(result.current.pane.isStarting).toBe(false);
});

test("a second page waits for the chat of the first one", async () => {
	const { result, rerender } = show();
	act(() => result.current.context.ask("Question A"));
	rerender({ pageKey: "/training/b" });
	expect(result.current.pane).toMatchObject({
		isStarting: false,
		isBusy: true,
	});
	finish(true);
	await act(settle);
	expect(result.current.pane.isBusy).toBe(false);
});

test("a chat that someone deletes gives the question box back", async () => {
	const { result, rerender } = show();
	act(() => result.current.context.ask("Why?"));
	workspaces = [{ id: "chat-1" }];
	finish(true);
	await act(settle);
	expect(result.current.pane.workspaceId).toBe("chat-1");
	workspaces = [];
	rerender({ pageKey: "/training/a" });
	expect(result.current.pane).toMatchObject({
		workspaceId: null,
		isStarting: false,
	});
});
