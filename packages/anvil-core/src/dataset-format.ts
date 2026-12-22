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
	if (
		CHAT_COLUMNS.some((name) => {
			const turns = row[name];
			return Array.isArray(turns) && turns.length > 0;
		})
	)
		return "chat";
	if (QUESTION_COLUMNS.some(isText) && ANSWER_COLUMNS.some(isText))
		return "pairs";
	return typeof row.text === "string" && row.text.trim() ? "text" : null;
}
