import { expect, test } from "bun:test";
import { parseTags, runLabelsSchema } from "./run-labels";

test("tags are split at commas and listed once", () => {
	expect(parseTags(" support, rank 16,,Support ")).toEqual([
		"support",
		"rank 16",
	]);
	expect(runLabelsSchema.parse({ tags: ["a", "A", "b"] }).tags).toEqual([
		"a",
		"b",
	]);
	expect(runLabelsSchema.safeParse({ tags: ["a,b"] }).success).toBe(false);
});
