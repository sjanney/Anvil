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

test("keeps a filter once, and removes it", () => {
	const { saveFilter, removeFilter } = useWorkbenchStore.getState();
	const filter = {
		filter: { text: "Lora ", status: "failed", projectId: null },
		sort: { by: "size" },
	} as const;
	const same = {
		...filter,
		filter: { ...filter.filter, text: "lora", tag: null },
	};
	saveFilter(filter);
	saveFilter(same);
	saveFilter({ ...filter, sort: { by: "date" } });
	expect(useWorkbenchStore.getState().savedFilters).toHaveLength(2);
	removeFilter(filter);
	expect(useWorkbenchStore.getState().savedFilters).toEqual([
		{ ...filter, sort: { by: "date" } },
	]);
});
