/** Columns with a whole conversation. */
export const CHAT_COLUMNS = ["messages", "conversations"];
export const QUESTION_COLUMNS = [
	"prompt",
	"instruction",
	"question",
	"query",
	"input",
];
export const ANSWER_COLUMNS = [
	"completion",
	"response",
	"output",
	"answer",
	"chosen",
];

export type DatasetFormat = "chat" | "pairs" | "text";

/** How the fine-tuning recipe reads this row. Null when it would skip the row. */
export function datasetFormat(
	row: Readonly<Record<string, unknown>>,
): DatasetFormat | null {
	const isText = (name: string) => typeof row[name] === "string";
	const isFull = (name: string) =>
		isText(name) && (row[name] as string).trim().length > 0;
	const chat = CHAT_COLUMNS.map((name) => row[name]).find(
		(turns) => Array.isArray(turns) && turns.length > 0,
	);
	// The recipe learns the assistant turns, so a chat needs one.
	if (chat) return (chat as unknown[]).some(isAnswerTurn) ? "chat" : null;
	const question = QUESTION_COLUMNS.find(isText);
	const answer = ANSWER_COLUMNS.find(isText);
	if (question && answer)
		return isFull(question) && isFull(answer) ? "pairs" : null;
	return isFull("text") ? "text" : null;
}

function isAnswerTurn(turn: unknown) {
	const { role, from } = (turn ?? {}) as { role?: unknown; from?: unknown };
	return ["assistant", "gpt"].includes(String(role ?? from));
}
