export interface EvalExample {
	prompt: string;
	expected: string;
}

export const MAX_EXAMPLES = 1000;
const MAX_TEXT = 4096;

const QUESTIONS = ["prompt", "instruction", "question", "query", "input"];
const ANSWERS = [
	"expected",
	"completion",
	"response",
	"output",
	"answer",
	"chosen",
];

type Row = Record<string, unknown>;

const text = (value: unknown) =>
	typeof value === "string" ? value.trim().slice(0, MAX_TEXT) : "";

function firstText(row: Row, names: string[]) {
	return names.map((name) => text(row[name])).find(Boolean) ?? "";
}

function toExample(row: Row): EvalExample | null {
	if (Array.isArray(row.messages)) {
		const turns = row.messages as Row[];
		const answer = turns.findLast(({ role }) => role === "assistant");
		const question = turns.findLast(({ role }) => role === "user");
		const example = {
			prompt: text(question?.content),
			expected: text(answer?.content),
		};
		return example.prompt && example.expected ? example : null;
	}
	const example = {
		prompt: firstText(row, QUESTIONS),
		expected: firstText(row, ANSWERS),
	};
	return example.prompt && example.expected ? example : null;
}

/** Reads JSON lines, or one JSON list, with the same columns as training data. */
export function parseExamples(source: string): EvalExample[] {
	const trimmed = source.trim();
	const rows: unknown[] = [];
	try {
		const whole: unknown = JSON.parse(trimmed);
		rows.push(...(Array.isArray(whole) ? whole : [whole]));
	} catch {
		for (const line of trimmed.split("\n")) {
			try {
				rows.push(JSON.parse(line));
			} catch {}
		}
	}
	return rows
		.filter((row): row is Row => typeof row === "object" && row !== null)
		.map(toExample)
		.filter((example) => example !== null)
		.slice(0, MAX_EXAMPLES);
}
