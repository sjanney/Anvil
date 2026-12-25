import { expect, test } from "bun:test";
import { deleteItems } from "./deleteItems";

test("an item that is still needed does not stop the others", async () => {
	const removed: string[] = [];
	const needed = new Error("Another run needs it.");
	const problems = await deleteItems(
		["a", "b", "c"].map((id) => ({ kind: "run", id })),
		async ({ id }) => {
			if (id === "b") throw needed;
			removed.push(id);
		},
	);
	expect(removed).toEqual(["a", "c"]);
	expect(problems).toEqual([needed]);
});
