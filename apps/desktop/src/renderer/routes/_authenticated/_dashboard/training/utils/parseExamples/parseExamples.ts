export interface EvalExample {
	prompt: string;
	expected: string;
}

export const MAX_EXAMPLES = 1000;
export const MAX_TEXT = 4096;

export interface ParsedExamples {
	examples: EvalExample[];
	/** Rows that are not used, by reason. */
	unused: { overLimit: number; tooLong: number; incomplete: number };
}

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
	typeof value === "string" ? value.trim() : "";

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
export function parseExamples(source: string): ParsedExamples {
	const trimmed = source.trim();
	const rows: unknown[] = [];
	try {
		const whole: unknown = JSON.parse(trimmed);
		rows.push(...(Array.isArray(whole) ? whole : [whole]));
	} catch {
		for (const line of trimmed.split("\n")) {
			if (!line.trim()) continue;
			try {
				rows.push(JSON.parse(line));
			} catch {
				rows.push(null);
			}
		}
	}
	const complete = rows.flatMap((row) => {
		const example =
			typeof row === "object" && row !== null ? toExample(row as Row) : null;
		return example ? [example] : [];
	});
	// A cut question or answer would give a wrong score.
	const fitting = complete.filter(
		({ prompt, expected }) =>
			prompt.length <= MAX_TEXT && expected.length <= MAX_TEXT,
	);
	return {
		examples: fitting.slice(0, MAX_EXAMPLES),
		unused: {
			overLimit: Math.max(0, fitting.length - MAX_EXAMPLES),
			tooLong: complete.length - fitting.length,
			incomplete: rows.length - complete.length,
		},
	};
}
