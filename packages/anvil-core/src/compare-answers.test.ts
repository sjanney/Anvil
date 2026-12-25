import { expect, test } from "bun:test";
import { compareAnswers } from "./compare-answers";

const row = (prompt: string, answer: string, correct: boolean) => ({
	prompt,
	expected: "yes",
	answer,
	correct,
});

test("pairs answers by example, not by position", () => {
	const result = compareAnswers(
		[row("a", "yes", true), row("b", "no", false), row("c", "yes", true)],
		[row("c", "maybe", false), row("b", "yes", true), row("a", "yes", true)],
	);
	expect(result).toEqual({
		onlyFirst: [
			{ prompt: "c", expected: "yes", first: "yes", second: "maybe" },
		],
		onlySecond: [{ prompt: "b", expected: "yes", first: "no", second: "yes" }],
		bothRight: 1,
		bothWrong: 0,
		unmatched: 0,
	});
});

test("counts repeated examples once each, and examples of one side", () => {
	const result = compareAnswers(
		[row("a", "no", false), row("a", "no", false), row("b", "no", false)],
		[row("a", "yes", true), row("d", "yes", true)],
	);
	expect(result.onlySecond).toHaveLength(1);
	expect(result.unmatched).toBe(3);
});
