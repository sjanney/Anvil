import { expect, test } from "bun:test";
import { normalizeQuote } from "@superset/chat/core";
import { codeQuote, terminalQuote } from "./chatQuotes";

test("code keeps its place, its lines and its indentation", () => {
	const text = "\tif (a) {\n\t\tb();\n\t}";
	const quote = codeQuote("src/a.ts", { text, startLine: 3, endLine: 5 });
	expect(normalizeQuote(quote)).toBe(`src/a.ts:L3-L5\n${text}`);
});

test("one line has no range", () => {
	expect(codeQuote("a.ts", { text: "x", startLine: 7, endLine: 7 })).toBe(
		"a.ts:L7\nx",
	);
});

test("code too long for a quote becomes its location", () => {
	const text = "x".repeat(4000);
	expect(codeQuote("a.ts", { text, startLine: 1, endLine: 90 })).toBe(
		"a.ts:L1-L90",
	);
});

test("terminal output says what it is, and is refused when too long", () => {
	expect(terminalQuote("npm ERR! code 1")).toBe(
		"Terminal output:\nnpm ERR! code 1",
	);
	expect(terminalQuote("x".repeat(4000))).toBeNull();
});
