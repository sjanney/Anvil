import { expect, test } from "bun:test";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readAnswers } from "./artifacts";
import { containsAnswer, evaluationSpec, lastNumber } from "./local-model";

const python = Bun.which("python3");

test.skipIf(!python)("contains matches whole words and numbers", () => {
	const cases: [answer: string, expected: string, correct: boolean][] = [
		["It is 4.", "4", true],
		["4, 5 and 6", "4", true],
		["4km, or 4 km", "4", true],
		["14, so the answer is 4", "4", true],
		["The answer is 14.", "4", false],
		["It is 4.5", "4", false],
		["It is 3.4", "4", false],
		["It is 4,000", "4", false],
		["It is 1,004", "4", false],
		["Paris, in France", "paris", true],
		["a category", "cat", false],
		["C'est l'été", "été", true],
		["Это кошка.", "кошка", true],
		["Это кошками", "кошка", false],
		["答案是东京。", "东京", true],
		["서울입니다", "서울", true],
		["２４", "４", false],
		["कमी", "कम", false],
	];
	const { stdout, stderr } = Bun.spawnSync([
		python ?? "python3",
		"-c",
		`${containsAnswer}\nimport json, sys\nprint(json.dumps([contains_answer(a, e) for a, e, _ in json.loads(sys.argv[1])]))`,
		JSON.stringify(cases),
	]);
	expect(stderr.toString()).toBe("");
	const results = JSON.parse(stdout.toString()) as boolean[];
	expect(cases.map(([a, e], at) => [a, e, results[at]])).toEqual(cases);
});

test.skipIf(!python)("the last number of a text is its answer", () => {
	const cases: [text: string, number: number | null][] = [
		["The answer is 42.", 42],
		["2 + 2 = 4, and 4 * 3 = 12", 12],
		["It costs $1,250.50", 1250.5],
		["**7**", 7],
		["x=-3", -3],
		["10-4", 4],
		["It is \u22125 degrees", -5],
		[".5", 0.5],
		["4.0", 4],
		["2e3", 2000],
		["６", 6],
		["100%", 100],
		["I do not know", null],
	];
	const { stdout, stderr } = Bun.spawnSync([
		python ?? "python3",
		"-c",
		`${containsAnswer}\n${lastNumber}\nimport json, sys\nprint(json.dumps([None if (n := last_number(text)) is None else float(n) for text, _ in json.loads(sys.argv[1])]))`,
		JSON.stringify(cases),
	]);
	expect(stderr.toString()).toBe("");
	const results = JSON.parse(stdout.toString()) as (number | null)[];
	expect(cases.map(([text], at) => [text, results[at]])).toEqual(cases);
});

function evaluateWords(
	folder: string,
	scoring: "number" | "pattern",
	expected: string[],
) {
	const { command, args } = evaluationSpec(
		{
			name: "Check",
			scoring,
			examples: expected.map((value) => ({ prompt: "a", expected: value })),
		},
		{ model: folder },
		python ?? undefined,
	);
	return Bun.spawnSync([command, ...args], {
		env: { ...process.env, ANVIL_RUN_DIR: folder, PYTHONPATH: folder },
	});
}

const STEPS_MODEL = `
from collections import namedtuple
Part = namedtuple("Part", "text finish_reason")

def load(path, adapter_path=None):
    return None, None

def stream_generate(model, tokenizer, prompt, max_tokens, sampler):
    yield Part(f"First 1, then 4.\\nAnswer: 1,{max_tokens}", "stop")
`;

test.skipIf(!python)("an evaluation scores by number and by pattern", () => {
	const folder = mkdtempSync(join(tmpdir(), "anvil-eval-"));
	const metrics = () =>
		JSON.parse(readFileSync(join(folder, "metrics.json"), "utf8"));
	try {
		writeLibrary(folder, STEPS_MODEL);
		writeFileSync(join(folder, "config.json"), '{"quantization": {}}');
		evaluateWords(folder, "number", ["1512.0", "4"]);
		expect(metrics()).toEqual({ number_match: 0.5, examples: 2 });
		evaluateWords(folder, "pattern", ["Answer: 1,\\d{3}$", "^Answer"]);
		expect(metrics()).toEqual({ pattern_match: 0.5, examples: 2 });
		expect(
			evaluateWords(folder, "pattern", ["ok", "("]).stderr.toString(),
		).toContain("The pattern of example 2 is not valid");
		expect(() => evaluateWords(folder, "number", ["4", "four"])).toThrow(
			"example 2 has no number",
		);
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
});

test.skipIf(!python)("an evaluation scores with contains", () => {
	const folder = mkdtempSync(join(tmpdir(), "anvil-eval-"));
	try {
		const { command, args } = evaluationSpec(
			{
				name: "Check",
				scoring: "contains",
				examples: [
					{ prompt: "a", expected: "B" },
					{ prompt: "a", expected: "a" },
				],
			},
			// After "a" this model always writes "b".
			{
				tiny: {
					alphabet: ["a", "b"],
					weights: [
						[0, 1],
						[1, 0],
					],
				},
			},
			python ?? undefined,
		);
		const { stderr } = Bun.spawnSync([command, ...args], {
			env: { ...process.env, ANVIL_RUN_DIR: folder },
		});
		expect(stderr.toString()).toBe("");
		expect(
			JSON.parse(readFileSync(join(folder, "metrics.json"), "utf8")),
		).toEqual({ contains_match: 0.5, examples: 2 });
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
});

/** Writes ten words, then stops by itself. */
const WORDY_MODEL = `
from collections import namedtuple
Part = namedtuple("Part", "text finish_reason")

def load(path, adapter_path=None):
    return None, None

def stream_generate(model, tokenizer, prompt, max_tokens, sampler):
    count = min(10, max_tokens)
    for index in range(count):
        yield Part("word ", None)
    yield Part("", "stop" if max_tokens > 10 else "length")
`;

/** Puts a stand-in for mlx-lm in the folder. */
function writeLibrary(folder: string, code: string) {
	mkdirSync(join(folder, "mlx_lm"));
	writeFileSync(join(folder, "mlx_lm", "__init__.py"), code);
	writeFileSync(
		join(folder, "mlx_lm", "sample_utils.py"),
		"def make_sampler(temp):\n    return temp",
	);
}

test.skipIf(!python)("an answer that reached the limit is marked", async () => {
	const folder = mkdtempSync(join(tmpdir(), "anvil-eval-"));
	try {
		writeLibrary(folder, WORDY_MODEL);
		writeFileSync(join(folder, "config.json"), '{"quantization": {}}');
		const evaluate = async (maxTokens?: number) => {
			const { command, args } = evaluationSpec(
				{
					name: "Check",
					scoring: "exact",
					maxTokens,
					examples: [{ prompt: "a", expected: "b" }],
				},
				{ model: folder },
				python ?? undefined,
			);
			const { stderr } = Bun.spawnSync([command, ...args], {
				env: { ...process.env, ANVIL_RUN_DIR: folder, PYTHONPATH: folder },
			});
			expect(stderr.toString()).toBe("");
			return await readAnswers(folder);
		};
		expect(await evaluate(3)).toEqual([
			expect.objectContaining({ answer: "word word word", cut: true }),
		]);
		expect(await evaluate()).toEqual([expect.objectContaining({ cut: false })]);
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
});
