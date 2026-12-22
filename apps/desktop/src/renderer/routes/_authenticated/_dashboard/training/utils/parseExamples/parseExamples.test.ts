import { expect, test } from "bun:test";
import { parseExamples } from "./parseExamples";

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
		),
	).toEqual([
		{ prompt: "a", expected: "1" },
		{ prompt: "b", expected: "2" },
		{ prompt: "c", expected: "3" },
	]);
	expect(parseExamples('[{"prompt":"a","expected":"1"}]')).toHaveLength(1);
	expect(parseExamples("plain text")).toEqual([]);
});
