export interface ScoredAnswer {
	prompt: string;
	expected: string;
	answer: string;
	correct: boolean;
}

export interface AnswerPair {
	prompt: string;
	expected: string;
	first: string;
	second: string;
}

export interface AnswerComparison {
	/** Examples that only the first evaluation got right. */
	onlyFirst: AnswerPair[];
	onlySecond: AnswerPair[];
	bothRight: number;
	bothWrong: number;
	/** Examples that only one of the evaluations has. */
	unmatched: number;
}

const keyOf = ({ prompt, expected }: ScoredAnswer) =>
	JSON.stringify([prompt, expected]);

/** Pairs the answers of two evaluations by example, in the order of the first. */
export function compareAnswers(
	first: readonly ScoredAnswer[],
	second: readonly ScoredAnswer[],
): AnswerComparison {
	// An evaluation can hold the same example more than once.
	const waiting = new Map<string, ScoredAnswer[]>();
	for (const answer of second) {
		const same = waiting.get(keyOf(answer));
		if (same) same.push(answer);
		else waiting.set(keyOf(answer), [answer]);
	}
	const result: AnswerComparison = {
		onlyFirst: [],
		onlySecond: [],
		bothRight: 0,
		bothWrong: 0,
		unmatched: 0,
	};
	let matched = 0;
	for (const answer of first) {
		const other = waiting.get(keyOf(answer))?.shift();
		if (!other) {
			result.unmatched++;
			continue;
		}
		matched++;
		if (answer.correct && other.correct) result.bothRight++;
		else if (!answer.correct && !other.correct) result.bothWrong++;
		else
			(answer.correct ? result.onlyFirst : result.onlySecond).push({
				prompt: answer.prompt,
				expected: answer.expected,
				first: answer.answer,
				second: other.answer,
			});
	}
	result.unmatched += second.length - matched;
	return result;
}
