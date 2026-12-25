import { afterEach, expect, test } from "bun:test";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalPlayground } from "./local-playground";

const python = Bun.which("python3");

/** A stand-in for mlx-lm. It writes a line to `loads` each time it loads a model. */
const LIBRARY = `
import os, sys, time
from collections import namedtuple
Part = namedtuple("Part", "text finish_reason")
Weight = namedtuple("Weight", "nbytes")

class Model:
    def __init__(self, path):
        self.path = path
    def parameters(self):
        return Weight(int(open(self.path + "/size").read()))

class Tokenizer:
    def encode(self, text):
        return text.split()

def load(path, adapter_path=None):
    with open(os.path.join(os.path.dirname(path), "loads"), "a") as loads:
        loads.write(f"{os.getpid()}\\n")
    return Model(path), Tokenizer()

def stream_generate(model, tokenizer, prompt, max_tokens, sampler):
    if prompt == "wait":
        time.sleep(60)
    if prompt == "break":
        raise ValueError("No memory left")
    if prompt == "slowly":
        yield Part("One\\n", None)
        while not os.path.exists(model.path + "/go"):
            time.sleep(0.005)
    print("A library can print too")
    yield Part(f"{prompt}|{max_tokens}|{sampler}", "stop")
`;

const folders: string[] = [];
const playgrounds: LocalPlayground[] = [];

afterEach(() => {
	for (const playground of playgrounds.splice(0)) playground.stop();
	for (const folder of folders.splice(0))
		rmSync(folder, { recursive: true, force: true });
});

function setup(idleMs?: number) {
	const root = mkdtempSync(join(tmpdir(), "anvil-playground-"));
	folders.push(root);
	const write = (path: string, text: string, mode?: number) => {
		mkdirSync(join(root, path, ".."), { recursive: true });
		writeFileSync(join(root, path), text, { mode });
	};
	write("mlx_lm/__init__.py", LIBRARY);
	write("mlx_lm/sample_utils.py", "def make_sampler(temp):\n    return temp");
	write("mlx/__init__.py", "");
	write("mlx/utils.py", "def tree_flatten(tree):\n    return [('w', tree)]");
	write("loads", "");
	write(
		"python",
		`#!/bin/sh\nPYTHONPATH='${root}' exec '${python}' "$@"\n`,
		0o755,
	);
	const model = (name: string, size = 1) => {
		write(`${name}/config.json`, '{"quantization": {}}');
		write(`${name}/size`, String(size));
		return { model: join(root, name) };
	};
	const playground = new LocalPlayground(idleMs);
	playgrounds.push(playground);
	const ask = (
		source: { model: string },
		prompt = "Hello",
		options: {
			system?: string;
			temperature?: number;
			history?: { prompt: string; answer: string }[];
			signal?: AbortSignal;
		} = {},
	) =>
		playground.generate(
			{
				prompt,
				maxTokens: 5,
				temperature: 0,
				system: options.system,
				history: options.history,
				...(options.temperature && { temperature: options.temperature }),
			},
			source,
			options.signal,
			join(root, "python"),
		);
	const listen = (source: { model: string }, onText: (text: string) => void) =>
		playground.generate(
			{ prompt: "slowly", maxTokens: 5, temperature: 0 },
			source,
			undefined,
			join(root, "python"),
			onText,
		);
	const loads = () =>
		readFileSync(join(root, "loads"), "utf8")
			.trim()
			.split("\n")
			.filter(Boolean);
	return { playground, model, ask, listen, loads, write };
}

async function until(condition: () => boolean) {
	while (!condition()) await Bun.sleep(5);
}

const isRunning = (pid?: string) => {
	try {
		process.kill(Number(pid), 0);
		return true;
	} catch {
		return false;
	}
};

test.skipIf(!python)("sends the options to the model", async () => {
	const { model, ask } = setup();
	const a = model("a");
	expect(
		await ask(a, "Hello", { system: "Be brief.", temperature: 0.5 }),
	).toEqual({ text: "Be brief.\n\nHello|5|0.5", cut: false, leftOut: 0 });
	expect(await ask(a)).toEqual({ text: "Hello|5|0", cut: false, leftOut: 0 });
});

test.skipIf(!python)(
	"a follow-up comes with the earlier questions that fit",
	async () => {
		const { model, ask, write } = setup();
		const a = model("a");
		const history = [
			{ prompt: "one", answer: "1" },
			{ prompt: "two", answer: "2" },
		];
		expect(await ask(a, "three", { history, system: "Count." })).toEqual({
			text: "Count.\n\none\n\n1\n\ntwo\n\n2\n\nthree|5|0",
			cut: false,
			leftOut: 0,
		});
		// 5 tokens for the answer leave room for one question, its answer and the prompt.
		write(
			"a/config.json",
			'{"quantization": {}, "max_position_embeddings": 8}',
		);
		expect(await ask(a, "three", { history })).toEqual({
			text: "two\n\n2\n\nthree|5|0",
			cut: false,
			leftOut: 1,
		});
	},
);

test.skipIf(!python)(
	"two small models stay loaded, and a third takes a place",
	async () => {
		const { model, ask, loads } = setup();
		const [a, b, c] = [model("a"), model("b"), model("c")];
		for (const source of [a, b, a, b]) await ask(source);
		expect(loads()).toHaveLength(2);
		await ask(c);
		const [first, second] = loads();
		await until(() => !isRunning(first));
		expect(isRunning(second)).toBe(true);
	},
);

test.skipIf(!python)("gives the text before the answer ends", async () => {
	const { model, listen, write } = setup();
	const a = model("a");
	const parts: string[] = [];
	const answer = await listen(a, (text) => {
		parts.push(text);
		// The model waits for this file, so the text came while it was writing.
		write("a/go", "");
	});
	expect(parts[0]).toBe("One\n");
	expect(answer?.text).toBe("One\nslowly|5|0");
});

test.skipIf(!python)("a large model does not stay loaded", async () => {
	const { model, ask, loads } = setup();
	await ask(model("a", Number.MAX_SAFE_INTEGER));
	await until(() => !isRunning(loads()[0]));
});

test.skipIf(!python)("a model whose files changed loads again", async () => {
	const { model, ask, loads, write } = setup();
	const a = model("a");
	await ask(a);
	write("a/size", "22");
	await ask(a);
	expect(loads()).toHaveLength(2);
});

test.skipIf(!python)(
	"free closes the models, also the one that answers now",
	async () => {
		const { playground, model, ask, loads } = setup();
		const a = model("a");
		await ask(a);
		playground.free();
		await until(() => !isRunning(loads()[0]));
		const asked = ask(a);
		playground.free();
		expect(await asked).toMatchObject({ text: "Hello|5|0" });
		await until(() => !isRunning(loads()[1]));
	},
);

test.skipIf(!python)("an idle model is closed", async () => {
	const { model, ask, loads } = setup(1);
	await ask(model("a"));
	await until(() => !isRunning(loads()[0]));
});

test.skipIf(!python)("a canceled question leaves no process", async () => {
	const { model, ask, loads } = setup();
	const cancel = new AbortController();
	const asked = ask(model("a"), "wait", { signal: cancel.signal });
	await until(() => loads().length === 1);
	cancel.abort();
	await expect(asked).rejects.toThrow();
	await until(() => !isRunning(loads()[0]));
});

test.skipIf(!python)(
	"says what went wrong, and answers the next question",
	async () => {
		const { model, ask } = setup();
		const a = model("a");
		await expect(ask(a, "break")).rejects.toThrow("ValueError: No memory left");
		expect(await ask(a)).toMatchObject({ cut: false, leftOut: 0 });
	},
);
