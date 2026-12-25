import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";

/** Files that Anvil can split into rows. */
export const ROW_FILES = [".jsonl", ".json", ".csv", ".tsv", ".txt"];
const MAX_FILE_BYTES = 1024 ** 3;
/** A field this long is unlikely to repeat by chance, so a copy of it alone counts. */
const LONG_FIELD = 32;

export interface Row {
	/** Line in the file, from 1. For a JSON array, the item, from 1. */
	line: number;
	/** The row as it appears in the file. Never sent to an agent. */
	raw: string;
	/** Lower case, with one space between words, and the values of a JSON row joined. */
	text: string;
	/** The long text values of a JSON row, each on its own. */
	fields: string[];
}

export function normalize(text: string) {
	return text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

function leaves(value: unknown): string[] {
	if (typeof value === "string") return [value];
	if (typeof value === "number" || typeof value === "boolean")
		return [String(value)];
	if (Array.isArray(value)) return value.flatMap(leaves);
	if (value && typeof value === "object")
		return Object.values(value).flatMap(leaves);
	return [];
}

function row(line: number, raw: string, value?: unknown): Row {
	const parts = value === undefined ? [raw] : leaves(value);
	return {
		line,
		raw,
		text: normalize(parts.join(" ")),
		fields:
			value === undefined
				? []
				: parts.map(normalize).filter((part) => part.length >= LONG_FIELD),
	};
}

function parseJson(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

/** Splits a data file into rows. A CSV or TSV header is not a row. */
export function readRows(file: string): Row[] {
	const extension = extname(file).toLowerCase();
	if (!ROW_FILES.includes(extension))
		throw new Error(
			`Anvil reads rows from ${ROW_FILES.join(", ")} files, not ${extension || "files without an extension"}.`,
		);
	if (statSync(file).size > MAX_FILE_BYTES)
		throw new Error("The file is larger than 1 GB.");
	const content = readFileSync(file, "utf8");
	if (extension === ".json") {
		const value = parseJson(content);
		if (!Array.isArray(value))
			throw new Error("A .json file must hold one array of rows.");
		return value.map((item, index) =>
			row(index + 1, JSON.stringify(item), item),
		);
	}
	const lines = content.split(/\r?\n/);
	const first = extension === ".csv" || extension === ".tsv" ? 1 : 0;
	const rows: Row[] = [];
	for (let index = first; index < lines.length; index++) {
		const raw = lines[index] as string;
		if (!raw.trim()) continue;
		rows.push(
			row(index + 1, raw, extension === ".jsonl" ? parseJson(raw) : undefined),
		);
	}
	return rows.filter(({ text }) => text.length > 0);
}

/** The data files under a path: the file itself, or the row files in a folder, outside hidden folders. */
export function rowFiles(path: string): string[] {
	if (!statSync(path).isDirectory())
		return ROW_FILES.includes(extname(path).toLowerCase()) ? [path] : [];
	return readdirSync(path, { recursive: true, withFileTypes: true })
		.filter(
			(entry) =>
				entry.isFile() && ROW_FILES.includes(extname(entry.name).toLowerCase()),
		)
		.map((entry) => join(entry.parentPath, entry.name))
		.filter((file) =>
			relative(path, file)
				.split(sep)
				.every((part) => !part.startsWith(".") && part !== "node_modules"),
		)
		.sort();
}

export const hashText = (text: string) =>
	createHash("sha256").update(text).digest("hex").slice(0, 16);

export function hashFile(file: string) {
	return createHash("sha256").update(readFileSync(file)).digest("hex");
}
