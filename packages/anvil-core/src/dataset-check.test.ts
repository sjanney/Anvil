import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { datasetCheckSchema, datasetCheckScript } from "./dataset-check";

const python = Bun.which("python3");
let folder: string;

beforeEach(() => {
	folder = mkdtempSync(join(tmpdir(), "anvil-check-"));
	// Stands in for the package, which CI does not have.
	mkdirSync(join(folder, "modules"));
	writeFileSync(
		join(folder, "modules", "datasets.py"),
		`import json
def load_dataset(kind, data_files, split):
    return [json.loads(line) for line in open(data_files)]
def get_dataset_config_names(*_, **__): return []
`,
	);
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

function check(rows: unknown[]) {
	writeFileSync(
		join(folder, "rows.jsonl"),
		rows.map((row) => JSON.stringify(row)).join("\n"),
	);
	const { stdout, stderr } = Bun.spawnSync(
		[python ?? "python3", "-c", datasetCheckScript, "rows.jsonl", "512"],
		{
			cwd: folder,
			env: { ...process.env, PYTHONPATH: join(folder, "modules") },
		},
	);
	if (!stdout.length) throw new Error(stderr.toString());
	const report = datasetCheckSchema.parse(JSON.parse(stdout.toString()));
	if (report.state !== "checked") throw new Error(report.state);
	return report;
}

test.skipIf(!python)("finds copies and rows that the recipe leaves out", () => {
	const report = check([
		{ prompt: "What is 1+1?", completion: "It is 2" },
		{ prompt: "What is  1+1? ", completion: "It is 2" },
		{ prompt: "Empty", completion: " " },
		{ other: "column" },
		{ prompt: "What is 1+2?", completion: "It is 3" },
		{ prompt: "What is 1+1?", completion: "It is 2" },
	]);
	expect(report).toMatchObject({ rows: 6, usable: 4, limited: false });
	expect(report.problems).toEqual([
		{ kind: "copy", rows: 2, examples: [2, 6] },
		{ kind: "empty_content", rows: 1, examples: [3] },
		{ kind: "no_columns", rows: 1, examples: [4] },
	]);
});

test.skipIf(!python)("finds long rows and private information", () => {
	const { problems } = check([
		{ text: "word ".repeat(500) },
		{ text: "Write to ana@example.com" },
		{ text: "Pay with 4242 4242 4242 4242" },
		{ text: "Order 1234 5678 9012 3456" },
		{ text: `The key is hf_${"a".repeat(34)}` },
	]);
	expect(problems.map(({ kind, examples }) => [kind, examples])).toEqual([
		["long", [1]],
		["email", [2]],
		["card", [3]],
		["api_key", [5]],
	]);
});

test.skipIf(!python)("counts labels, and only labels", () => {
	const rows = (answer: (at: number) => string) =>
		Array.from({ length: 30 }, (_, at) => ({
			prompt: `Ticket ${at}`,
			completion: answer(at),
		}));
	expect(check(rows((at) => (at < 27 ? "bug" : "question"))).labels).toEqual([
		{ label: "bug", rows: 27 },
		{ label: "question", rows: 3 },
	]);
	expect(check(rows((at) => `Answer ${at}`)).labels).toEqual([]);
	const copies = rows((at) => `Answer ${at % 3}`).map((row, at) => ({
		...row,
		prompt: `Ticket ${at % 3}`,
	}));
	expect(check(copies).labels).toEqual([]);
});
