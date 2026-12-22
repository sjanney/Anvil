import { expect, test } from "bun:test";
import { cardRunId } from "./cardRunId";

test("a card gives each slot its own ID, and the same one each time", () => {
	const ids = Array.from({ length: 32 }, (_, slot) =>
		cardRunId("m1", "{}", slot),
	);
	expect(new Set([...ids, cardRunId("m2", "{}", 0)]).size).toBe(33);
	expect(cardRunId("m1", "{}", 5)).toBe(ids[5] as string);
	for (const id of ids)
		expect(id).toMatch(
			/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/,
		);
});
