import { expect, test } from "bun:test";
import { compareAnswers, topicWord } from "./answerChanges";

const answer = (prompt: string, text: string, correct: boolean) => ({
	prompt,
	expected: "yes",
	answer: text,
	correct,
});

test("pairs repeated questions one to one and drops questions only one eval had", () => {
	const compared = compareAnswers(
		[
			answer("a", "yes", true),
			answer("a", "no", false),
			answer("old", "yes", true),
		],
		[
			answer("a", "no", false),
			answer("a", "yes", true),
			answer("new", "yes", true),
		],
	);
	expect(compared.map(({ change }) => change)).toEqual(["worse", "better"]);
	expect(topicWord("Can I get a refund after 45 days?")).toBe("refund");
});
