import type { AnswerChange } from "@anvil/core";
import type { EvalAnswer } from "renderer/routes/_authenticated/_dashboard/training/$runId/components/EvalAnswers";

export interface ComparedAnswer {
	prompt: string;
	expected: string;
	before: string;
	after: string;
	isCorrect: boolean;
	change: AnswerChange;
}

const keyOf = ({ prompt, expected }: EvalAnswer) =>
	JSON.stringify([prompt, expected]);

/** Pairs the answers of two evals to the same questions, in the order of `after`. */
export function compareAnswers(
	before: readonly EvalAnswer[],
	after: readonly EvalAnswer[],
): ComparedAnswer[] {
	const waiting = new Map<string, EvalAnswer[]>();
	for (const answer of before) {
		const key = keyOf(answer);
		waiting.set(key, [...(waiting.get(key) ?? []), answer]);
	}
	return after.flatMap((answer) => {
		const was = waiting.get(keyOf(answer))?.shift();
		if (!was) return [];
		return [
			{
				prompt: answer.prompt,
				expected: answer.expected,
				before: was.answer,
				after: answer.answer,
				isCorrect: answer.correct,
				change:
					was.correct === answer.correct
						? "same"
						: answer.correct
							? "better"
							: "worse",
			},
		];
	});
}

/** A word to look for in the training data. The longest one says most about the topic. */
export function topicWord(prompt: string): string {
	const words = prompt.match(/[\p{L}\p{N}]+/gu) ?? [];
	return words.reduce(
		(longest, word) => (word.length > longest.length ? word : longest),
		"",
	);
}
