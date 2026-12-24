import { beforeEach, expect, test } from "bun:test";
import {
	type ChatLaunch,
	recentChatComposer,
	useChatLaunchStore,
} from "./chat-launch";

const box = { left: 0, top: 0, width: 720, height: 118 };
const launch: Omit<ChatLaunch, "hasArrived"> = {
	workspaceId: "a",
	prompt: "Train a tiny model",
	page: {} as HTMLElement,
	from: { composer: box, text: box, mark: null },
};
const store = () => useChatLaunchStore.getState();

beforeEach(() =>
	useChatLaunchStore.setState({ launch: null, lastComposer: null }),
);

test("only the chat that was launched can finish the motion", () => {
	store().begin(launch);
	store().arrive("b");
	store().end("b");
	expect(store().launch?.hasArrived).toBe(false);
	store().arrive("a");
	expect(store().launch?.hasArrived).toBe(true);
	store().end("a");
	expect(store().launch).toBeNull();
});

test("a composer that left the screen earlier is not a starting place", () => {
	store().leave(box, 1000);
	expect(recentChatComposer(1100)).toEqual(box);
	expect(recentChatComposer(5000)).toBeNull();
});
