import { deflateSync, inflateSync } from "node:zlib";
import { runSpecSchema, SMALL_RUN_DISK_GIB } from "@anvil/core";
import { z } from "zod";
import { hubRepoId } from "./hugging-face";
import type { TinyTextCheckpoint } from "./tiny-text-checkpoint";
import { TrainingError } from "./training-error";

const checkpointChoice = {
	model: hubRepoId.optional(),
	checkpointRunId: z.uuid().optional(),
	/** A checkpoint of that run. Without it, the run's tiny text checkpoint. */
	checkpoint: z.string().min(1).max(255).optional(),
};

export const playgroundInput = z.object({
	...checkpointChoice,
	prompt: z.string().trim().min(1).max(4096),
	maxTokens: z.number().int().min(1).max(1024).default(96),
	/** Instructions that come before the prompt. */
	system: z.string().trim().max(4096).optional(),
	/** At 0, a model gives the same answer each time. */
	temperature: z.number().min(0).max(2).default(0),
	/** Earlier questions to this model with its answers, oldest first. */
	history: z
		.array(
			z.object({
				prompt: z.string().trim().min(1).max(4096),
				answer: z.string().max(100_000),
			}),
		)
		.max(50)
		.optional(),
});

export const evaluationScoring = z.enum([
	"exact",
	"contains",
	"number",
	"pattern",
]);

export type EvaluationScoring = z.infer<typeof evaluationScoring>;
export type EvaluationExample = z.infer<
	typeof evaluationInput
>["examples"][number];

/** An answer that is scored by number or pattern often explains its steps first. */
const STEPS_TOKENS = 512;

const MAX_EVAL_TOKENS = 2048;

export const evaluationInput = z.object({
	...checkpointChoice,
	name: runSpecSchema.shape.name,
	scoring: evaluationScoring.default("exact"),
	/** The most tokens in one answer. Without it, the expected answer sets it. */
	maxTokens: z.number().int().min(1).max(MAX_EVAL_TOKENS).optional(),
	examples: z
		.array(
			z.object({
				prompt: z.string().trim().min(1).max(4096),
				expected: z.string().trim().min(1).max(4096),
			}),
		)
		.min(1)
		.max(1000),
});

/** What a script opens: a downloaded model, a saved folder, or both for an adapter. */
export interface ModelSource {
	model?: string;
	adapter?: string;
	/** Where to find the tokenizer when the checkpoint does not include one. */
	tokenizer?: string;
	tiny?: TinyTextCheckpoint;
}

const loadModel = `
import os
os.environ["HF_HUB_OFFLINE"] = "1"
from pathlib import Path

def read_config(source):
    if Path(source).is_dir():
        path = Path(source) / "config.json"
    else:
        from huggingface_hub import hf_hub_download
        path = hf_hub_download(source, "config.json", local_files_only=True)
    return json.loads(Path(path).read_text())

def with_template(tokenizer, prompt, system, history=()):
    turns = [(turn["prompt"], turn["answer"]) for turn in history]
    if not getattr(tokenizer, "chat_template", None):
        return "\\n\\n".join([system] * bool(system) + [text for turn in turns for text in turn] + [prompt])
    messages = [
        {"role": role, "content": text}
        for turn in turns
        for role, text in zip(("user", "assistant"), turn)
    ] + [{"role": "user", "content": prompt}]
    def apply(messages):
        return tokenizer.apply_chat_template(messages, add_generation_prompt=True, enable_thinking=False, return_dict=False)
    if system:
        from jinja2 import TemplateError
        try:
            return apply([{"role": "system", "content": system}, *messages])
        except TemplateError:
            # Some templates, such as Gemma's, refuse a system prompt.
            messages[0]["content"] = system + "\\n\\n" + messages[0]["content"]
    return apply(messages)

def fit_history(history, prompt, max_tokens, system):
    """Leaves out the oldest questions that do not fit in the context of the model."""
    config = read_config(source["model"])
    context = config.get("max_position_embeddings") or (config.get("text_config") or {}).get("max_position_embeddings") or 4096
    if not getattr(tokenizer, "chat_template", None):
        context = min(context, 4096)
    while history:
        tokens = with_template(tokenizer, prompt, system, history)
        length = len(tokenizer.encode(tokens) if isinstance(tokens, str) else tokens)
        if length + max_tokens <= context:
            break
        history = history[1:]
    return history

adapter = source.get("adapter")
if (adapter and (Path(adapter) / "adapters.safetensors").exists()) or "quantization" in read_config(source["model"]):
    from mlx_lm import load, stream_generate
    from mlx_lm.sample_utils import make_sampler
    model, tokenizer = load(source["model"], adapter_path=adapter)

    def complete(prompt, max_tokens, system=None, temperature=0, history=(), show=lambda text: None):
        text = ""
        for part in stream_generate(model, tokenizer, with_template(tokenizer, prompt, system, history), max_tokens=max_tokens, sampler=make_sampler(temperature)):
            text += part.text
            show(part.text)
        return text, part.finish_reason == "length"
else:
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer, TextStreamer
    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    has_tokenizer = not Path(source["model"]).is_dir() or (Path(source["model"]) / "tokenizer_config.json").exists()
    tokenizer = AutoTokenizer.from_pretrained(source["model"] if has_tokenizer else source.get("tokenizer") or source["model"], local_files_only=True, trust_remote_code=False)
    model = AutoModelForCausalLM.from_pretrained(source["model"], local_files_only=True, trust_remote_code=False, use_safetensors=True, dtype="auto")
    if adapter:
        from peft import PeftModel
        model = PeftModel.from_pretrained(model, adapter)
    model.to(device).eval()
    stops = model.generation_config.eos_token_id
    stops = stops if isinstance(stops, list) else [stops]

    class Shower(TextStreamer):
        def __init__(self, show):
            super().__init__(tokenizer, skip_prompt=True, skip_special_tokens=True)
            self.show = show
        def on_finalized_text(self, text, stream_end=False):
            self.show(text)

    def complete(prompt, max_tokens, system=None, temperature=0, history=(), show=lambda text: None):
        tokens = with_template(tokenizer, prompt, system, history)
        if isinstance(tokens, str):
            tokens = tokenizer(tokens, truncation=True, max_length=4096).input_ids
        sampling = {"do_sample": True, "temperature": float(temperature)} if temperature else {"do_sample": False}
        inputs = torch.tensor([tokens], device=device)
        # A beam search does not know its text before the end.
        streamer = Shower(show) if (model.generation_config.num_beams or 1) == 1 else None
        with torch.inference_mode():
            output = model.generate(inputs, attention_mask=torch.ones_like(inputs), max_new_tokens=max_tokens, streamer=streamer, **sampling, pad_token_id=tokenizer.eos_token_id)
        written = output[0][len(tokens):].tolist()
        return tokenizer.decode(written, skip_special_tokens=True), len(written) >= max_tokens and written[-1] not in stops
`.trim();

const loadTinyTextModel = `
alphabet = source["tiny"]["alphabet"]
weights = source["tiny"]["weights"]
tokens = {character: index for index, character in enumerate(alphabet)}
next_tokens = [max(range(len(row)), key=row.__getitem__) for row in weights]

def fit_history(history, prompt, max_tokens, system):
    return history

def complete(prompt, max_tokens, system=None, temperature=0, history=(), show=lambda text: None):
    last = tokens.get(prompt[-1], tokens.get(" ", 0)) if prompt else tokens.get(" ", 0)
    result = []
    for _ in range(max_tokens):
        last = next_tokens[last]
        result.append(alphabet[last])
    # It never stops by itself, so the limit is not a cut.
    return "".join(result), False
`.trim();

/** Finds the expected answer in a longer one, but not a part of a word or a number. */
export const containsAnswer = `
import re
import unicodedata

# These scripts put no space between words, or join endings to them.
UNSPACED = re.compile("[\\u0e00-\\u0eff\\u1000-\\u109f\\u1100-\\u11ff\\u1780-\\u17ff\\u3040-\\u30ff\\u3400-\\u9fff\\uac00-\\ud7af\\uf900-\\ufaff\\U00020000-\\U0003ffff]")

def kind(character):
    if not character or UNSPACED.match(character):
        return None
    return {"N": "number", "L": "word", "M": "word"}.get(unicodedata.category(character)[0])

def is_joined(left, right):
    if kind(left[-1:]) and kind(left[-1:]) == kind(right[:1]):
        return True
    # A decimal such as 4.5, or a number such as 4,000.
    return bool(re.search(r"\\d[.,]?$", left) and re.match(r"[.,]?\\d", right))

def contains_answer(answer, expected):
    answer, expected = (unicodedata.normalize("NFC", text.lower()) for text in (answer, expected))
    start = answer.find(expected)
    while start >= 0:
        end = start + len(expected)
        if not is_joined(answer[:start], expected) and not is_joined(expected, answer[end:]):
            return True
        start = answer.find(expected, start + 1)
    return False
`.trim();

/** The last number in a text, because a model that shows its steps ends with the answer. */
export const lastNumber = `
from decimal import Decimal

NUMBER = re.compile(r"(?:(?<![\\w.)])[-+])?(?:(?:\\d{1,3}(?:,\\d{3})+(?!\\d)|\\d+)(?:\\.\\d+)?|(?<!\\d)\\.\\d+)(?:[eE][-+]?\\d{1,3}(?!\\d))?")

def last_number(text):
    text = unicodedata.normalize("NFKC", text).replace("\\u2212", "-")
    found = NUMBER.findall(text)
    return Decimal(found[-1].replace(",", "")) if found else None
`.trim();

export const RESULT_MARK = "anvil-result:";
export const TEXT_MARK = "anvil-text:";

// Two models can stay loaded, so each may take a quarter of the memory.
const checkSize = `
if "device" in globals():
    size = sum(weight.numel() * weight.element_size() for weight in model.parameters())
else:
    from mlx.utils import tree_flatten
    size = sum(weight.nbytes for _, weight in tree_flatten(model.parameters()))
if globals().get("device") == "cuda":
    memory = torch.cuda.get_device_properties(0).total_memory
else:
    memory = os.sysconf("SC_PHYS_PAGES") * os.sysconf("SC_PAGE_SIZE")
can_stay = size * 4 <= memory
`.trim();

/** Loads the model once, then answers each line of its input until that closes. */
export function playgroundScript(source: ModelSource) {
	return `
import json
import sys
import time
source = json.loads(sys.argv[1])
${source.tiny ? `${loadTinyTextModel}\ncan_stay = True` : `${loadModel}\n${checkSize}`}

def live():
    """Sends the text while the model writes it, at most 20 times a second."""
    unsent, sent_at = "", 0
    def show(text):
        nonlocal unsent, sent_at
        unsent += text
        if unsent and time.monotonic() - sent_at > 0.05:
            print("${TEXT_MARK}" + json.dumps(unsent), flush=True)
            unsent, sent_at = "", time.monotonic()
    return show

for line in sys.stdin:
    request = json.loads(line)
    asked = request.get("history") or []
    history = fit_history(asked, request["prompt"], request["maxTokens"], request.get("system"))
    text, cut = complete(request["prompt"], request["maxTokens"], request.get("system"), request["temperature"], history, live())
    print("${RESULT_MARK}" + json.dumps({"text": text, "cut": cut, "leftOut": len(asked) - len(history), "canStay": can_stay}), flush=True)
`.trim();
}

function evaluationScript(source: ModelSource) {
	return `
import base64
import json
import sys
import zlib
request = json.loads(zlib.decompress(base64.b64decode("".join(sys.argv[1:]))))
source = request["source"]
scoring = request["scoring"]
${containsAnswer}
${lastNumber}
# Before the model loads, so a mistake shows at once.
if scoring == "pattern":
    patterns = []
    for number, example in enumerate(request["examples"], start=1):
        try:
            patterns.append(re.compile(example["expected"].strip()))
        except re.error as error:
            sys.exit(f"The pattern of example {number} is not valid: {error}")

def is_correct(index, answer, expected):
    if scoring == "contains":
        return contains_answer(answer, expected)
    if scoring == "number":
        number = last_number(answer)
        return number is not None and number == last_number(expected)
    if scoring == "pattern":
        return bool(patterns[index].search(answer))
    return answer == expected

${source.tiny ? loadTinyTextModel : loadModel}
import os
from pathlib import Path

directory = Path(os.environ["ANVIL_RUN_DIR"])
metric = scoring + "_match"
matched = 0
with (directory / "metrics.jsonl").open("w") as history, (directory / "answers.jsonl").open("w") as answers:
    for step, example in enumerate(request["examples"], start=1):
        expected = example["expected"].strip()
        length = min(64, len(expected)) if "tiny" in source else request.get("maxTokens") or (${STEPS_TOKENS} if scoring in ("number", "pattern") else max(64, 2 * len(expected)))
        answer, cut = complete(example["prompt"], length)
        answer = answer.strip()
        correct = is_correct(step - 1, answer, expected)
        matched += int(correct)
        answers.write(json.dumps({**example, "answer": answer, "correct": correct, "cut": cut}) + "\\n")
        answers.flush()
        history.write(json.dumps({"step": step, metric: matched / step}) + "\\n")
        history.flush()
        print(f"Evaluated {step} / {len(request['examples'])}")
(directory / "metrics.json").write_text(json.dumps({metric: matched / len(request["examples"]), "examples": len(request["examples"])}))
`.trim();
}

// Linux limits one argument to 128 KiB, and the supervisor passes the command as one.
const MAX_PAYLOAD = 80 * 1024;

export function evaluationSpec(
	input: z.output<typeof evaluationInput>,
	source: ModelSource,
	interpreter = "python3",
	gpuCount?: number,
) {
	const withoutNumber =
		input.scoring === "number"
			? input.examples.findIndex(({ expected }) => !/\p{Nd}/u.test(expected))
			: -1;
	if (withoutNumber >= 0)
		throw new TrainingError(
			"PRECONDITION_FAILED",
			`The expected answer of example ${withoutNumber + 1} has no number.`,
		);
	const payload = deflateSync(
		JSON.stringify({
			source,
			examples: input.examples,
			scoring: input.scoring,
			maxTokens: input.maxTokens,
		}),
	).toString("base64");
	if (payload.length > MAX_PAYLOAD)
		throw new TrainingError(
			"PRECONDITION_FAILED",
			"The examples are too long for one evaluation. Use fewer or shorter examples.",
		);
	return runSpecSchema.parse({
		version: 1,
		name: input.name,
		command: interpreter,
		args: [
			"-u",
			"-c",
			evaluationScript(source),
			...(payload.match(/.{1,4096}/g) ?? []),
		],
		gpuCount,
		limits: { minFreeDiskGiB: SMALL_RUN_DISK_GIB },
	});
}

/** The model paths inside an evaluation spec, which its arguments hold compressed. */
export function evaluationPayload({ args }: { args: string[] }) {
	try {
		return inflateSync(
			Buffer.from(args.slice(3).join(""), "base64"),
		).toString();
	} catch {
		return "";
	}
}
