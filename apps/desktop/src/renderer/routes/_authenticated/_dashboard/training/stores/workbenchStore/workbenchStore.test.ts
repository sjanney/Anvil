import { expect, test } from "bun:test";
import { MAX_LINKED_CHATS, useWorkbenchStore } from "./workbenchStore";

test("remembers the chat of a page, and drops the oldest past the limit", () => {
	const { linkChat } = useWorkbenchStore.getState();
	for (let index = 0; index <= MAX_LINKED_CHATS; index++)
		linkChat(`/training/${index}`, `workspace-${index}`);
	linkChat("/training/1", "workspace-again");

	const { chats } = useWorkbenchStore.getState();
	expect(Object.keys(chats)).toHaveLength(MAX_LINKED_CHATS);
	expect(chats["/training/0"]).toBeUndefined();
	expect(chats["/training/1"]).toBe("workspace-again");
	expect(Object.keys(chats).at(-1)).toBe("/training/1");
	expect(localStorage.getItem("anvil-workbench")).toContain("workspace-again");
});
