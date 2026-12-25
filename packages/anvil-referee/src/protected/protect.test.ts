import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkData, leakText, registerSet, scoreSet } from "./protect";
import { ProtectedStore } from "./store";

const roots: string[] = [];
afterEach(() => {
	for (const root of roots.splice(0))
		rmSync(root, { recursive: true, force: true });
});

const question = (index: number) =>
	`Question ${index}: a train leaves the station at ${index} o'clock and travels ${index * 7} miles. When does it arrive?`;

function setup() {
	const root = mkdtempSync(join(tmpdir(), "anvil-protect-"));
	roots.push(root);
	const store = new ProtectedStore(join(root, ".git-dir"));
	const test = Array.from({ length: 20 }, (_, index) =>
		JSON.stringify({ question: question(index), answer: String(index) }),
	);
	writeFileSync(join(root, "test.jsonl"), `${test.join("\n")}\n`);
	writeFileSync(
		join(root, "score.js"),
		`const rows = require("fs").readFileSync(process.env.ANVIL_PROTECTED_FILE, "utf8");
console.log(rows);
console.log("accuracy: 0.75");`,
	);
	registerSet(store, {
		root,
		name: "math",
		file: "test.jsonl",
		scorer: { command: `"${process.execPath}" score.js`, metric: "accuracy" },
	});
	return { root, store };
}

test("the store keeps fingerprints of the rows, never the rows", () => {
	const { store } = setup();
	const saved = JSON.stringify(store.get("math"));
	expect(saved).not.toContain("train leaves");
	expect(store.get("math")?.rows).toBe(20);
});

test("a data file with a copied test row is found, with its line, and the text for an agent has no row", () => {
	const { root, store } = setup();
	const train = [
		JSON.stringify({ question: "What is two and two?", answer: "4" }),
		JSON.stringify({ prompt: question(3), completion: "3" }),
		JSON.stringify({ question: "Name a colour.", answer: "red" }),
	];
	writeFileSync(join(root, "train.jsonl"), train.join("\n"));
	const found = checkData(store, { root, paths: ["train.jsonl"] });
	expect(found).toEqual([
		{
			file: "train.jsonl",
			same: [{ line: 2, set: "math", kind: "same", similarity: 1 }],
			near: [],
		},
	]);
	expect(leakText(found)).toBe(
		"train.jsonl: 1 row is in a protected test set (set math, line 2).",
	);
	const shown = checkData(store, {
		root,
		paths: ["train.jsonl"],
		showRows: true,
	});
	expect(shown[0]?.same[0]?.row).toBe(train[1]);
});

test("a row that differs a little from a test row is a near copy", () => {
	const { root, store } = setup();
	const changed = question(5).replace(
		"When does it arrive?",
		"When will it arrive?",
	);
	writeFileSync(
		join(root, "train.csv"),
		`text\n"${changed}"\nSomething else entirely, about cooking rice.\n`,
	);
	const [found] = checkData(store, { root, paths: ["."] });
	expect(found?.same).toEqual([]);
	expect(found?.near.map(({ line }) => line)).toEqual([2]);
	expect(found?.near[0]?.similarity).toBeGreaterThan(0.75);
	expect(found?.near[0]?.similarity).toBeLessThan(1);
});

test("a scoring returns the number only, is counted, and notices a changed file or scorer", async () => {
	const { root, store } = setup();
	const first = await scoreSet(store, { root, name: "math", by: "agent" });
	expect(first).toMatchObject({
		score: 0.75,
		scorings: 1,
		fileChanged: false,
		scorerChanged: false,
	});
	expect(JSON.stringify(first)).not.toContain("train leaves");

	writeFileSync(
		join(root, "test.jsonl"),
		`${JSON.stringify({ question: "new" })}\n`,
	);
	writeFileSync(join(root, "score.js"), `console.log("accuracy: 1")`);
	const second = await scoreSet(store, { root, name: "math", by: "terminal" });
	expect(second).toMatchObject({
		score: 1,
		scorings: 2,
		fileChanged: true,
		scorerChanged: true,
	});
	expect(store.get("math")?.scorings.map(({ by }) => by)).toEqual([
		"agent",
		"terminal",
	]);
});

test("a failed scorer shows its exit code, not its output", async () => {
	const { root, store } = setup();
	writeFileSync(
		join(root, "score.js"),
		`console.error(require("fs").readFileSync(process.env.ANVIL_PROTECTED_FILE, "utf8")); process.exit(3)`,
	);
	const result = await scoreSet(store, { root, name: "math", by: "agent" });
	expect(result.score).toBeNull();
	expect(result.notes[0]).toContain("exit code 3");
	expect(JSON.stringify(result)).not.toContain("train leaves");
});
