import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { z } from "zod";
import { TrainingError } from "./training-error";

const MAX_BYTES = 64 * 1024 * 1024;
const MAX_CACHED = 2;
const MAX_TURN_CHARS = 20_000;
const BYTES_PER_TOKEN = 4;

export const datasetIssues = [
	"duplicate",
	"empty",
	"validation",
	"unreadable",
] as const;
export type DatasetIssue = (typeof datasetIssues)[number];

export const datasetFileInput = z.object({
	workspaceId: z.string().min(1),
	file: z.string().trim().min(1).max(1024),
	validation: z.string().trim().min(1).max(1024).optional(),
	filter: z.enum([...datasetIssues, "long"]).optional(),
	/** Estimated tokens after which training cuts an example. */
	maxTokens: z.number().int().min(1),
	search: z.string().trim().max(200).default(""),
	offset: z.number().int().min(0).default(0),
	limit: z.number().int().min(1).max(100).default(5),
});

interface Turn {
	role: string;
	content: string;
}

interface Example {
	turns: Turn[];
	tokens: number;
	/** The part that must not also be in the validation set. */
	question: string;
	issues: DatasetIssue[];
}

// The same column names as the LoRA recipe in @anvil/core.
const QUESTIONS = ["prompt", "instruction", "question", "query", "input"];
const ANSWERS = ["completion", "response", "output", "answer", "chosen"];
const ROLES: Record<string, string> = { human: "user", gpt: "assistant" };

const asText = (value: unknown) =>
	typeof value === "string"
		? value
		: value == null
			? ""
			: JSON.stringify(value);

function conversation(row: Record<string, unknown>): Turn[] | null {
	const turns = [row.messages, row.conversations].find(
		(value) => Array.isArray(value) && value.length > 0,
	) as Record<string, unknown>[] | undefined;
	return (
		turns?.map((turn) => {
			const role = asText(turn?.role ?? turn?.from);
			return {
				role: ROLES[role] ?? role,
				content: asText(turn?.content ?? turn?.value),
			};
		}) ?? null
	);
}

function questionAndAnswer(row: Record<string, unknown>): Turn[] | null {
	const find = (names: string[]) =>
		names.find((name) => typeof row[name] === "string");
	const question = find(QUESTIONS);
	const answer = find(ANSWERS);
	if (!question || !answer) return null;
	const input = question === "instruction" && row.input;
	return [
		{
			role: "user",
			content: asText(row[question]) + (input ? `\n\n${asText(input)}` : ""),
		},
		{ role: "assistant", content: asText(row[answer]) },
	];
}

const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

function toExample(row: unknown): Example {
	const record =
		row && typeof row === "object" ? (row as Record<string, unknown>) : {};
	const dialog = conversation(record) ?? questionAndAnswer(record);
	const text = typeof record.text === "string" ? record.text : null;
	const turns = dialog ?? [{ role: "text", content: text ?? asText(row) }];
	const isReadable = dialog !== null || text !== null;
	const bytes = turns.reduce(
		(sum, { content }) => sum + Buffer.byteLength(content),
		0,
	);
	const isEmpty = !turns.at(-1)?.content.trim();
	return {
		turns,
		tokens: Math.ceil(bytes / BYTES_PER_TOKEN),
		question: normalize(
			(dialog ? dialog.slice(0, -1) : turns)
				.map(({ content }) => content)
				.join("\n"),
		),
		issues: isReadable ? (isEmpty ? ["empty"] : []) : ["unreadable"],
	};
}

export function parseCsv(text: string): Record<string, string>[] {
	const lines: string[][] = [[]];
	let value = "";
	let isQuoted = false;
	const endValue = () => {
		lines.at(-1)?.push(value);
		value = "";
	};
	for (let index = 0; index < text.length; index++) {
		const character = text[index];
		if (isQuoted) {
			if (character !== '"') value += character;
			else if (text[index + 1] === '"') {
				value += '"';
				index++;
			} else isQuoted = false;
		} else if (character === '"') isQuoted = true;
		else if (character === ",") endValue();
		else if (character === "\n") {
			endValue();
			lines.push([]);
		} else if (character !== "\r") value += character;
	}
	if (value || lines.at(-1)?.length) endValue();
	const [header = [], ...rows] = lines.filter(
		(line) => line.length > 1 || line[0],
	);
	return rows.map((row) =>
		Object.fromEntries(header.map((name, index) => [name, row[index] ?? ""])),
	);
}

function parseRows(text: string, extension: string): unknown[] {
	if (extension === ".csv") return parseCsv(text);
	if (extension === ".json") {
		try {
			const parsed: unknown = JSON.parse(text);
			return Array.isArray(parsed) ? parsed : [parsed];
		} catch {
			// Some .json files hold one object on each line.
		}
	}
	return text
		.split("\n")
		.filter((line) => line.trim())
		.map((line) => {
			try {
				return JSON.parse(line);
			} catch {
				return line;
			}
		});
}

const cache = new Map<string, { version: string; examples: Example[] }>();

/** Git leaves ignored data out of a workspace, so the project folder can hold it instead. */
async function findFile(roots: readonly string[], file: string) {
	for (const root of roots) {
		// A link in the project can still lead to a data disk.
		const path = resolve(root, file);
		if (!path.startsWith(resolve(root) + sep))
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"The dataset must be in the project folder.",
			);
		const info = await stat(path).catch(() => null);
		if (info?.isFile()) return { path, info };
	}
	throw new TrainingError("NOT_FOUND", `The file does not exist: ${file}`);
}

async function readExamples(roots: readonly string[], file: string) {
	const extension = extname(file).toLowerCase();
	if (![".jsonl", ".json", ".csv"].includes(extension))
		throw new TrainingError(
			"PRECONDITION_FAILED",
			"Anvil can show JSONL, JSON and CSV files.",
		);
	const { path, info } = await findFile(roots, file);
	if (info.size > MAX_BYTES)
		throw new TrainingError(
			"PRECONDITION_FAILED",
			"The dataset is larger than 64 MB. Use a smaller sample of it.",
		);
	const version = `${info.mtimeMs}:${info.size}`;
	const known = cache.get(path);
	if (known?.version === version) return known.examples;
	const examples = parseRows(await readFile(path, "utf8"), extension).map(
		toExample,
	);
	const counts = new Map<string, number>();
	const keys = examples.map(({ turns }) =>
		normalize(turns.map(({ content }) => content).join("\n")),
	);
	for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
	for (const [index, example] of examples.entries())
		if ((counts.get(keys[index] ?? "") ?? 0) > 1)
			example.issues.push("duplicate");
	cache.delete(path);
	cache.set(path, { version, examples });
	for (const old of [...cache.keys()].slice(0, -MAX_CACHED)) cache.delete(old);
	return examples;
}

export async function readDatasetFile(
	roots: readonly string[],
	{
		file,
		validation,
		filter,
		maxTokens,
		search,
		offset,
		limit,
	}: Omit<z.output<typeof datasetFileInput>, "workspaceId">,
) {
	const examples = await readExamples(roots, file);
	const heldOut = new Set(
		validation
			? (await readExamples(roots, validation)).map(({ question }) => question)
			: [],
	);
	const rows = examples.map((example, index) => ({
		...example,
		index,
		issues:
			example.question && heldOut.has(example.question)
				? [...example.issues, "validation" as const]
				: example.issues,
	}));
	const lengths = new Map<number, number>();
	for (const { tokens } of rows)
		lengths.set(tokens, (lengths.get(tokens) ?? 0) + 1);
	const query = search.toLowerCase();
	const matches = rows.filter(
		({ tokens, issues, turns }) =>
			(!filter ||
				(filter === "long" ? tokens > maxTokens : issues.includes(filter))) &&
			(!query ||
				turns.some(({ content }) => content.toLowerCase().includes(query))),
	);
	return {
		total: rows.length,
		matched: matches.length,
		counts: Object.fromEntries(
			datasetIssues.map((issue) => [
				issue,
				rows.filter(({ issues }) => issues.includes(issue)).length,
			]),
		) as Record<DatasetIssue, number>,
		/** Estimated tokens, and how many examples have that length. */
		lengths: [...lengths].sort(([a], [b]) => a - b),
		rows: matches
			.slice(offset, offset + limit)
			.map(({ index, turns, tokens, issues }) => ({
				index,
				tokens,
				issues,
				turns: turns.map(({ role, content }) => ({
					role,
					content: content.slice(0, MAX_TURN_CHARS),
				})),
			})),
	};
}

export type DatasetFilePage = Awaited<ReturnType<typeof readDatasetFile>>;
