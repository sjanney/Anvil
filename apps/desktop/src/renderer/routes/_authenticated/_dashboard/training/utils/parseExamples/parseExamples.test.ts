import { expect, test } from "bun:test";
import { MAX_EXAMPLES, MAX_TEXT, parseExamples } from "./parseExamples";

test("reads the training data shapes and skips rows without an answer", () => {
	expect(
		parseExamples(
			[
				'{"prompt":"a","completion":"1"}',
				'{"question":"b","answer":" 2 "}',
				'{"messages":[{"role":"user","content":"c"},{"role":"assistant","content":"3"}]}',
				'{"prompt":"no answer"}',
				"not json",
			].join("\n"),
		).examples,
	).toEqual([
		{ prompt: "a", expected: "1" },
		{ prompt: "b", expected: "2" },
		{ prompt: "c", expected: "3" },
	]);
	expect(
		parseExamples('[{"prompt":"a","expected":"1"}]').examples,
	).toHaveLength(1);
	expect(parseExamples("plain text").examples).toEqual([]);
});

test("counts the rows that it does not use, and cuts no text", () => {
	const row = (prompt: string, expected: string) =>
		JSON.stringify({ prompt, expected });
	const { examples, unused } = parseExamples(
		[
			row("long answer", "x".repeat(MAX_TEXT + 1)),
			row("no answer", ""),
			"not json",
			"",
			...Array.from({ length: MAX_EXAMPLES + 5 }, (_, at) => row("q", `${at}`)),
		].join("\n"),
	);
	expect(examples).toHaveLength(MAX_EXAMPLES);
	expect(examples[0]).toEqual({ prompt: "q", expected: "0" });
	expect(unused).toEqual({ overLimit: 5, tooLong: 1, incomplete: 2 });
});
