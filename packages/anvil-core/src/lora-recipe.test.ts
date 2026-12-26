import { expect, test } from "bun:test";
import {
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loraRecipe } from "./lora-recipe";

const python = Bun.which("python3");

/** Loads the functions of the recipe, without training, and runs `code`. */
const harness = `
import json, os, sys
sys.argv = ["recipe", "--model=m", "--dataset=rows.jsonl", "--max-length=64"]
recipe = {"__name__": "recipe"}
exec(os.environ["RECIPE"], recipe)

class Tokenizer:
    eos_token_id = 0
    chat_template = None
    def encode(self, text):
        return [ord(letter) for letter in text]

class Templated(Tokenizer):
    chat_template = "yes"
    def apply_chat_template(self, turns, add_generation_prompt=False, return_dict=False):
        text = "".join("<" + turn["role"] + ">" + turn["content"] + ";" for turn in turns)
        return self.encode(text + ("<assistant>" if add_generation_prompt else ""))

def learned(sequences):
    return ["".join(chr(tokens[at]) for at in sorted(positions)) for tokens, positions in sequences]
`;

function recipe(code: string) {
	const directory = mkdtempSync(join(tmpdir(), "anvil-recipe-"));
	try {
		const { stdout, stderr, exitCode } = Bun.spawnSync(
			[python ?? "python3", "-c", `${harness}\n${code}`],
			{
				cwd: directory,
				env: { ...process.env, ANVIL_RUN_DIR: directory, RECIPE: loraRecipe },
			},
		);
		return {
			exitCode,
			stderr: stderr.toString(),
			result: () =>
				JSON.parse(stdout.toString().trim().split("\n").at(-1) ?? "null"),
		};
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

test.skipIf(!python)(
	"held-out rows stay the same for any seed and number of examples",
	() => {
		const run = recipe(`
rows = [{"text": "row %d" % (at % 60)} for at in range(80)]
sides = []
for seed, examples in [(0, 10), (7, 10), (0, 1000)]:
    recipe["seed"], recipe["args"].examples = seed, examples
    train, held, report = recipe["prepare"](Tokenizer(), rows)
    words = lambda sequences: ["".join(map(chr, tokens[:-1])) for tokens, _ in sequences]
    sides.append({"train": words(train), "held": sorted(words(held)), "fingerprint": report["held_out_fingerprint"]})
print(json.dumps(sides))
`);
		const [small, seeded, all] = run.result();
		expect(seeded.held).toEqual(small.held);
		expect(all.held).toEqual(small.held);
		expect(all.fingerprint).toBe(small.fingerprint);
		expect(small.train).toHaveLength(10);
		expect(seeded.train).not.toEqual(small.train);
		expect(all.train.filter((row: string) => all.held.includes(row))).toEqual(
			[],
		);
		// The first rows of the file are not the only ones that train.
		expect(small.train).not.toEqual(all.train.toSorted().slice(0, 10));
	},
);

test.skipIf(!python)(
	"a chat teaches every assistant turn and nothing else",
	() => {
		const run = recipe(`
chat = lambda *turns: {"messages": [{"role": role, "content": content} for role, content in turns]}
rows = [
    chat(("user", "q1"), ("assistant", "a1"), ("user", "q2"), ("assistant", "a2"), ("user", "q3")),
    chat(("user", "q"), ("assistant", "")),
    chat(("user", "q")),
    {"messages": [{"role": "user"}]},
    {"prompt": "q", "completion": " "},
    {"label": 1},
]
out = []
for tokenizer in [Templated(), Tokenizer()]:
    example, _ = recipe["convert"](rows[0])
    out.append(learned(recipe["encode"](tokenizer, example)))
out.append([recipe["convert"](row)[1] for row in rows[1:]])
print(json.dumps(out))
`);
		expect(run.result()).toEqual([
			["a1;a2;"],
			["a1a2\u0000"],
			[
				"empty_content",
				"no_answer",
				"broken_turns",
				"empty_content",
				"no_columns",
			],
		]);
	},
);

test.skipIf(!python)("a file of long prompts stops with the reason", () => {
	const run = recipe(`
rows = [{"prompt": "long " * 20 + str(at), "completion": "x"} for at in range(20)]
recipe["write_report"](recipe["prepare"](Templated(), rows)[2])
`);
	expect(run.exitCode).toBe(1);
	expect(run.stderr).toContain("Not enough usable rows to train: 0");
	expect(run.stderr).toContain("too_long");
});

test.skipIf(!python)("keeps only the rows that it encodes in memory", () => {
	const run = recipe(`
live = most = 0

class Row(dict):
    def __init__(self, at):
        global live, most
        super().__init__(text="row %d" % at)
        live += 1
        most = max(most, live)
    def __del__(self):
        global live
        live -= 1

class Rows:
    def __iter__(self):
        return (Row(at) for at in range(500))
    def __getitem__(self, at):
        return Row(at)

recipe["args"].examples = 10
train, held, report = recipe["prepare"](Tokenizer(), Rows())
same = recipe["prepare"](Tokenizer(), [{"text": "row %d" % at} for at in range(500)])[:2] == (train, held)
print(json.dumps([most, report["used"], report["held_out"], same]))
`);
	const [most, used, heldOut, same] = run.result();
	expect(most).toBeLessThan(5);
	expect([used, heldOut, same]).toEqual([10, 50, true]);
});

test.skipIf(!python)(
	"a step takes the next batches, as one large batch",
	() => {
		const run = recipe(`
recipe["args"].batch_size = 2
rows = [([0] * length, set(range(1, length))) for length in (2, 3, 4, 5, 6, 7, 8, 9)]
batches = recipe["train_batches"](rows)
lengths = lambda batch: sorted(len(tokens) for tokens, _ in batch)
plain = [lengths(recipe["batch_of"](rows, batches, step)) for step in range(1, 5)]
recipe["args"].accumulate = 2
joined = [[lengths(batch) for batch in recipe["batches_of"](rows, batches, step)] for step in (1, 2)]
two = [recipe["collate"](rows[:2]), recipe["collate"](rows[6:])]
print(json.dumps([plain, joined, recipe["shares_of"](two)]))
`);
		const [plain, joined, shares] = run.result();
		expect(joined).toEqual([plain.slice(0, 2), plain.slice(2)]);
		// 1 + 2 learned tokens in the first batch, and 7 + 8 in the second.
		expect(shares).toEqual([3 / 18, 15 / 18]);
	},
);

/** Trains on a backend that does nothing, and asks to stop at the chosen moment. */
const stopAt = (when: string) =>
	recipe(`
calls = []
class Backend:
    def step(self, batches):
        calls.append("step")
        return 1.0, 1.0
    def evaluate(self, ids, learned):
        calls.append("evaluate")
        return 1.0, 1
    def save(self, folder):
        calls.append("save")
    def usage(self):
        return {}

class Stopping(Backend):
    def ${when}(self, *batch):
        result = getattr(super(), "${when}")(*batch)
        if calls.count("step") == 4:
            recipe["request_stop"]()
        return result

recipe["args"].steps, recipe["eval_every"] = 16, 4
(recipe["checkpoints"].parent / "metrics.jsonl").write_text("")
row = ([1, 2, 3], {1, 2})
recipe["fit"](Stopping(), [row] * 8, [row] * 40)
saved = {folder.name: json.loads((folder / "anvil_checkpoint.json").read_text()) for folder in recipe["checkpoints"].iterdir()}
print(json.dumps([calls[calls.index("step"):], saved]))
`).result();

test.skipIf(!python)("a stop during validation saves at once", () => {
	const steps = ["step", "step", "step", "step"];
	const saved = { "step-4": { step: 4, validation_loss: null } };
	expect(stopAt("evaluate")).toEqual([[...steps, "evaluate", "save"], saved]);
	expect(stopAt("step")).toEqual([[...steps, "save"], saved]);
});

test.skipIf(!python)(
	"counts the tokens it trained, also after a resume",
	() => {
		const run = recipe(`
class Backend:
    def step(self, batches):
        return 1.0, 1.0
    def evaluate(self, ids, learned):
        return 1.0, 1
    def save(self, folder):
        pass
    def restore(self, folder):
        pass
    def usage(self):
        return {}

rows = [(list(range(length)), {1}) for length in (3, 4, 5, 9)]
def train(steps, resume=None):
    recipe["history"].clear()
    recipe["fit"].__globals__["resume"] = resume
    recipe["args"].batch_size, recipe["args"].steps = 2, steps
    result = recipe["fit"](Backend(), rows, rows)
    return [json.loads(line).get("trained_tokens") for line in recipe["history"]][-1], result["trained_tokens_per_second"] > 0

recipe["eval_every"] = 2
whole = train(4)
half = str(recipe["checkpoints"] / "step-2")
resumed = train(4, half)
state = recipe["checkpoints"].joinpath("step-2") / "training_state.json"
old = json.loads(state.read_text())
del old["tokens"]
state.write_text(json.dumps(old))
print(json.dumps([whole, resumed, train(4, half)]))
`).result();
		// Two passes over 21 tokens, without the padding.
		expect(run).toEqual([
			[42, true],
			[42, true],
			[null, true],
		]);
	},
);

const canTrain =
	python !== null &&
	process.platform === "darwin" &&
	process.arch === "arm64" &&
	Bun.spawnSync([
		python,
		"-c",
		"import importlib.util as u, sys; sys.exit(any(u.find_spec(n) is None for n in ['mlx', 'mlx_lm', 'datasets', 'transformers', 'tokenizers']))",
	]).exitCode === 0;

/** A two-layer model with a letter tokenizer, and three runs of the recipe on it. */
const training = `
import json, os, runpy, shutil, sys
from pathlib import Path
import mlx.core as mx
from mlx.utils import tree_flatten
from mlx_lm.models import llama
from tokenizers import Regex, Tokenizer, models, pre_tokenizers
from transformers import PreTrainedTokenizerFast

root = Path.cwd()
model = root / "model"
letters = "abcdefghijklmnopqrstuvwxyz0123456789 "
words = Tokenizer(models.WordLevel({"<e>": 0, "<u>": 1, **{letter: at + 2 for at, letter in enumerate(letters)}}, unk_token="<u>"))
words.pre_tokenizer = pre_tokenizers.Split(Regex("."), "isolated")
PreTrainedTokenizerFast(tokenizer_object=words, eos_token="<e>", unk_token="<u>").save_pretrained(model)
config = dict(model_type="llama", hidden_size=32, num_hidden_layers=2, intermediate_size=64,
    num_attention_heads=4, rms_norm_eps=1e-5, vocab_size=len(letters) + 2, tie_word_embeddings=False)
(model / "config.json").write_text(json.dumps(config))
mx.random.seed(1)
mx.save_safetensors(str(model / "model.safetensors"), dict(tree_flatten(llama.Model(llama.ModelArgs.from_dict(config)).parameters())))
(root / "rows.jsonl").write_text("".join(json.dumps({"prompt": "say %d" % at, "completion": "word %d" % (at * 7)}) + "\\n" for at in range(40)))

def train(name, rate="0.01", resume=""):
    out = root / name
    out.mkdir()
    os.environ.update(ANVIL_RUN_DIR=str(out), ANVIL_SEED="3", ANVIL_RESUME_FROM=resume)
    sys.argv = ["recipe", "--model=" + str(model), "--dataset=rows.jsonl", "--steps=12", "--rank=4", "--learning-rate=" + rate]
    try:
        runpy.run_path(str(root / "recipe.py"), run_name="__main__")
    except SystemExit as stopped:
        return str(stopped.code)
    return (out / "metrics.jsonl").read_text()

first, second = train("first"), train("second")
resumed = train("resumed", resume=str(root / "first/checkpoints/step-6"))
broken = train("broken", rate="1e38")
print(json.dumps([first, second, resumed, broken]))
`;

// Trained once while the file loads: importing MLX alone can take seconds, which
// would leave no room under the timeout of a test.
function trainTiny() {
	const directory = mkdtempSync(join(tmpdir(), "anvil-train-"));
	try {
		writeFileSync(join(directory, "recipe.py"), loraRecipe);
		const { stdout, stderr } = Bun.spawnSync(
			[python ?? "python3", "-c", training],
			{ cwd: directory, env: { ...process.env, HF_HUB_OFFLINE: "1" } },
		);
		const printed = stdout.toString().trim().split("\n").at(-1);
		if (!printed?.startsWith("[")) throw new Error(stderr.toString());
		const [first, second, resumed, broken] = JSON.parse(printed) as string[];
		const samples = (history = "") =>
			history
				.trim()
				.split("\n")
				.map((line) => JSON.parse(line));
		return {
			first,
			second,
			whole: samples(first),
			joined: samples(resumed),
			broken,
			savedByBroken: readdirSync(join(directory, "broken", "checkpoints")),
			last: JSON.parse(
				readFileSync(
					join(directory, "first/checkpoints/step-12/anvil_checkpoint.json"),
					"utf8",
				),
			),
		};
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

const trained = canTrain ? trainTiny() : null;

test.skipIf(!trained)("MLX gives the same metrics for the same seed", () => {
	expect(trained?.second).toBe(trained?.first);
});

test.skipIf(!trained)("MLX resumes to the same step and loss", () => {
	const { whole, joined, last } = trained as NonNullable<typeof trained>;
	expect(joined.map(({ step }) => step)).toEqual(whole.map(({ step }) => step));
	expect(joined.at(-1).validation_loss).toBeCloseTo(
		whole.at(-1).validation_loss,
		4,
	);
	expect(last).toEqual({
		step: 12,
		validation_loss: whole.at(-1).validation_loss,
	});
});

test.skipIf(!trained)("a loss that is not a number saves nothing", () => {
	expect(trained?.broken).toContain("is not a number at step");
	expect(trained?.savedByBroken).toEqual([]);
});
