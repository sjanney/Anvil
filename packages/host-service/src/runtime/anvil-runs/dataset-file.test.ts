import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { datasetFileInput, parseCsv, readDatasetFile } from "./dataset-file";

let parent: string;
let root: string;
let workspace: string;
beforeAll(() => {
	parent = mkdtempSync(join(tmpdir(), "anvil-dataset-"));
	root = join(parent, "project");
	workspace = join(parent, "workspace");
	mkdirSync(root);
	mkdirSync(workspace);
	writeFileSync(join(workspace, "both.jsonl"), '{"text":"new"}\n');
	writeFileSync(join(root, "both.jsonl"), '{"text":"old"}\n');
	const lines = [
		{ prompt: "Refund after a month?", completion: "No." },
		{ prompt: "Refund  after a month?", completion: "No." },
		{ instruction: "Translate", input: "hello", output: "" },
		{
			messages: [
				{ from: "human", value: "Hi" },
				{ from: "gpt", value: "Hello there" },
			],
		},
		{ text: "x".repeat(400) },
		{ label: 3 },
	];
	writeFileSync(
		join(root, "train.jsonl"),
		lines.map((line) => JSON.stringify(line)).join("\n"),
	);
	writeFileSync(
		join(root, "val.csv"),
		'question,answer\n"Hi","Another, longer answer"\n',
	);
	writeFileSync(join(parent, "secret.jsonl"), '{"text":"secret"}\n');
});
afterAll(() => rmSync(parent, { recursive: true, force: true }));

const read = (input: Record<string, unknown>) => {
	const { workspaceId: _, ...query } = datasetFileInput.parse({
		workspaceId: "w",
		file: "train.jsonl",
		maxTokens: 50,
		...input,
	});
	return readDatasetFile([workspace, root], query);
};

test("finds repeats, empty answers, unreadable rows and validation overlap", async () => {
	const page = await read({ validation: "val.csv", limit: 10 });
	expect(page.counts).toEqual({
		duplicate: 2,
		empty: 1,
		validation: 1,
		unreadable: 1,
	});
	expect(page.rows[3]).toMatchObject({
		issues: ["validation"],
		turns: [
			{ role: "user", content: "Hi" },
			{ role: "assistant", content: "Hello there" },
		],
	});
	expect(page.lengths.reduce((sum, [, count]) => sum + count, 0)).toBe(6);
});

test("filters, searches and pages", async () => {
	expect(
		(await read({ filter: "long" })).rows.map(({ index }) => index),
	).toEqual([4]);
	const page = await read({ search: "REFUND", offset: 1, limit: 1 });
	expect(page.matched).toBe(2);
	expect(page.rows.map(({ index }) => index)).toEqual([1]);
});

test("prefers the workspace, and uses the project for files that it does not have", async () => {
	const { rows } = await read({ file: "both.jsonl" });
	expect(rows[0]?.turns[0]?.content).toBe("new");
	expect((await read({})).total).toBe(6);
});

test("refuses files outside the project and formats it cannot read", async () => {
	await expect(read({ file: "../secret.jsonl" })).rejects.toThrow(
		"project folder",
	);
	await expect(read({ file: "missing.jsonl" })).rejects.toThrow(
		"does not exist",
	);
	await expect(read({ file: "train.parquet" })).rejects.toThrow("JSONL");
});

test("reads quoted CSV values", () => {
	expect(parseCsv('a,b\r\n"one, two","say ""hi""\nagain"\r\n')).toEqual([
		{ a: "one, two", b: 'say "hi"\nagain' },
	]);
});
