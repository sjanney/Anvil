import { expect, test } from "bun:test";
import { splitMatches } from "./splitMatches";

test("finds plain text in any case, also with signs of a pattern", () => {
	expect(splitMatches("Loss 1 (a+b) loss", "loss")).toEqual([
		"",
		"Loss",
		" 1 (a+b) ",
		"loss",
		"",
	]);
	expect(splitMatches("Loss 1 (a+b) loss", "(a+b)")[1]).toBe("(a+b)");
	expect(splitMatches("Loss", "")).toEqual(["Loss"]);
});
