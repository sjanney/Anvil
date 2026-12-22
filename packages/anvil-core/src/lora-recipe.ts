import {
	ANSWER_COLUMNS,
	CHAT_COLUMNS,
	QUESTION_COLUMNS,
} from "./dataset-format";

/**
 * Trains a LoRA adapter with MLX on Apple chips, or with PEFT on CUDA and CPU.
 * It holds out examples and measures the model before the first step, so the
 * result shows what the training changed.
 */
export const loraRecipe = String.raw`
import argparse
import importlib.util
import json
import math
import os
import platform
import random
import shutil
import signal
import sys
import time
import types
from itertools import islice
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("--model", required=True)
parser.add_argument("--dataset", required=True)
parser.add_argument("--steps", type=int, default=200)
parser.add_argument("--examples", type=int, default=1000)
parser.add_argument("--batch-size", type=int, default=4)
parser.add_argument("--rank", type=int, default=16)
parser.add_argument("--learning-rate", type=float, default=2e-4)
parser.add_argument("--max-length", type=int, default=512)
args = parser.parse_args()

output = Path(os.environ["ANVIL_RUN_DIR"])
checkpoints = output / "checkpoints"
checkpoints.mkdir(exist_ok=True)
seed = int(os.environ.get("ANVIL_SEED") or 0)
resume = os.environ.get("ANVIL_RESUME_FROM")
stopping = False

def request_stop(*_):
    global stopping
    stopping = True

signal.signal(signal.SIGTERM, request_stop)

class Stop(Exception):
    pass

history = (output / "metrics.jsonl").open("w")
def log(step, **values):
    history.write(json.dumps({"step": step, **values}) + "\n")
    history.flush()
    print(f"step {step}/{args.steps}: " + ", ".join(f"{name} {value:.4g}" for name, value in values.items()))

def read_rows():
    from datasets import get_dataset_config_names, load_dataset
    path = Path(args.dataset)
    if path.suffix in {".jsonl", ".json", ".csv", ".parquet"}:
        if not path.exists():
            sys.exit(f"The dataset file does not exist: {path}")
        kind = "json" if path.suffix in {".jsonl", ".json"} else path.suffix[1:]
        rows = load_dataset(kind, data_files=str(path), split="train")
    else:
        name, _, config = args.dataset.partition(":")
        config = config or get_dataset_config_names(name)[0]
        rows = load_dataset(name, config, split="train", streaming=True)
    return list(islice(rows, args.examples))

QUESTIONS = ${JSON.stringify(QUESTION_COLUMNS)}
ANSWERS = ${JSON.stringify(ANSWER_COLUMNS)}

def to_messages(row):
    for name in ${JSON.stringify(CHAT_COLUMNS)}:
        turns = row.get(name)
        if turns:
            roles = {"human": "user", "gpt": "assistant"}
            return [{
                "role": roles.get(turn.get("role") or turn.get("from"), turn.get("role") or turn.get("from")),
                "content": turn.get("content") or turn.get("value"),
            } for turn in turns]
    question = next((name for name in QUESTIONS if isinstance(row.get(name), str)), None)
    answer = next((name for name in ANSWERS if isinstance(row.get(name), str)), None)
    if not question or not answer:
        return None
    content = row[question]
    if question == "instruction" and row.get("input"):
        content += "\n\n" + row["input"]
    return [{"role": "user", "content": content}, {"role": "assistant", "content": row[answer]}]

def prepare(tokenizer):
    has_template = bool(getattr(tokenizer, "chat_template", None))
    examples = []
    for row in read_rows():
        messages = to_messages(row)
        if messages and has_template:
            examples.append({"messages": messages})
        elif messages:
            examples.append({"text": "\n".join(turn["content"] for turn in messages)})
        elif isinstance(row.get("text"), str) and row["text"].strip():
            examples.append({"text": row["text"]})
    if len(examples) < 4:
        sys.exit("The dataset needs 4 or more rows with a text, messages, or prompt and completion column.")
    kind = "messages" if "messages" in examples[0] else "text"
    examples = [example for example in examples if kind in example]
    # The split does not depend on the seed, so repeats share one validation set.
    random.Random(0).shuffle(examples)
    held_out = min(100, max(2, len(examples) // 10))
    train, validation = examples[held_out:], examples[:held_out]
    random.Random(seed).shuffle(train)
    print(f"{len(train)} training examples, {len(validation)} validation examples")
    return train, validation, kind

eval_every = max(1, min(50, args.steps // 4))
report_every = max(1, min(5, args.steps // 20))
losses = []
usage = {}

def record_speed(steps, started):
    seconds = time.monotonic() - started
    if steps and seconds:
        usage["steps_per_minute"] = 60 * steps / seconds

def finish_checkpoint(step, save):
    # A folder appears under its final name only when it is complete.
    partial, final = checkpoints / f".step-{step}", checkpoints / f"step-{step}"
    shutil.rmtree(partial, ignore_errors=True)
    partial.mkdir()
    save(partial)
    shutil.rmtree(final, ignore_errors=True)
    partial.rename(final)

def record_validation(step, loss):
    losses.append(loss)
    log(step, validation_loss=loss)

def train_with_mlx():
    import mlx.core as mx
    from mlx import nn
    from mlx.utils import tree_flatten
    from mlx_lm import load
    from mlx_lm.lora import CONFIG_DEFAULTS, train_model
    from mlx_lm.tuner.callbacks import TrainingCallback
    from mlx_lm.tuner.datasets import create_dataset

    # mlx_lm computes the loss in the precision of the model. Half precision
    # rounds small losses to steps of about 0.06, which hides real differences.
    cross_entropy = nn.losses.cross_entropy
    nn.losses.cross_entropy = lambda logits, *rest, **options: cross_entropy(logits.astype(mx.float32), *rest, **options)

    model, tokenizer = load(args.model)
    train, validation, kind = prepare(tokenizer)
    settings = types.SimpleNamespace(mask_prompt=kind == "messages")
    size = min(args.batch_size, len(train), len(validation))
    layers = min(16, len(model.layers))
    scratch = output / "adapter"
    options = {
        **CONFIG_DEFAULTS,
        "model": args.model, "train": True, "seed": seed, "iters": args.steps,
        "num_layers": layers, "batch_size": size, "learning_rate": args.learning_rate,
        "lora_parameters": {"rank": args.rank, "dropout": 0.0, "scale": 2.0},
        "steps_per_report": report_every, "steps_per_eval": eval_every, "save_every": args.steps + 1,
        "max_seq_length": args.max_length, "adapter_path": str(scratch),
        "resume_adapter_file": str(Path(resume) / "adapters.safetensors") if resume else None,
    }

    def save(folder):
        mx.save_safetensors(str(folder / "adapters.safetensors"), dict(tree_flatten(model.trainable_parameters())))
        shutil.copy(scratch / "adapter_config.json", folder)

    class Record(TrainingCallback):
        step = 0
        def on_train_loss_report(self, info):
            self.step = info["iteration"]
            log(self.step, loss=info["train_loss"])
            if info.get("peak_memory"):
                usage["peak_memory_gb"] = info["peak_memory"]
            if stopping:
                raise Stop
        def on_val_loss_report(self, info):
            record_validation(info["iteration"], info["val_loss"])
            if 0 < info["iteration"] < args.steps - 1:
                finish_checkpoint(info["iteration"], save)

    record = Record()
    started = time.monotonic()
    try:
        train_model(
            types.SimpleNamespace(**options), model,
            create_dataset(train, tokenizer, settings), create_dataset(validation, tokenizer, settings), record,
        )
    except Stop:
        print("Stopping: saving the adapter first.")
    record_speed(record.step, started)
    finish_checkpoint(record.step, save)
    shutil.rmtree(scratch, ignore_errors=True)

def train_with_peft():
    import torch
    from peft import LoraConfig, PeftModel, get_peft_model
    from transformers import AutoModelForCausalLM, AutoTokenizer

    torch.manual_seed(seed)
    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    dtype = torch.float32 if device == "cpu" else torch.bfloat16
    print(f"Training on {device}")
    tokenizer = AutoTokenizer.from_pretrained(args.model)
    base = AutoModelForCausalLM.from_pretrained(args.model, dtype=dtype).to(device)
    base.config.use_cache = False
    if resume:
        model = PeftModel.from_pretrained(base, resume, is_trainable=True)
    else:
        model = get_peft_model(base, LoraConfig(
            r=args.rank, lora_alpha=2 * args.rank, target_modules="all-linear", task_type="CAUSAL_LM",
        ))
    model.print_trainable_parameters()
    train, validation, _ = prepare(tokenizer)
    padding = tokenizer.pad_token_id if tokenizer.pad_token_id is not None else tokenizer.eos_token_id

    def encode(example):
        if "text" in example:
            tokens = tokenizer(example["text"]).input_ids + [tokenizer.eos_token_id]
            return tokens[:args.max_length], 0
        messages = example["messages"]
        tokens = tokenizer.apply_chat_template(messages, return_dict=False)
        prompt = tokenizer.apply_chat_template(messages[:-1], add_generation_prompt=True, return_dict=False)
        return tokens[:args.max_length], len(prompt)

    def loss_of(examples):
        encoded = [encode(example) for example in examples]
        width = max(len(tokens) for tokens, _ in encoded)
        ids, mask, labels = [], [], []
        for tokens, prompt in encoded:
            gap = width - len(tokens)
            ids.append(tokens + [padding] * gap)
            mask.append([1] * len(tokens) + [0] * gap)
            learned = [-100] * min(prompt, len(tokens)) + tokens[prompt:]
            labels.append(learned + [-100] * gap)
        if all(label == -100 for row in labels for label in row[1:]):
            return None
        batch = {"input_ids": ids, "attention_mask": mask, "labels": labels}
        return model(**{name: torch.tensor(value, device=device) for name, value in batch.items()}).loss

    def validate(step):
        model.eval()
        with torch.no_grad():
            values = [loss_of(validation[at:at + args.batch_size]) for at in range(0, len(validation), args.batch_size)]
        model.train()
        values = [value.item() for value in values if value is not None]
        if values:
            record_validation(step, sum(values) / len(values))

    optimizer = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=args.learning_rate)
    validate(0)
    recent, step, gradient_norm = [], 0, 0.0
    started = time.monotonic()
    for step in range(1, args.steps + 1):
        at = (step - 1) * args.batch_size
        loss = loss_of([train[(at + offset) % len(train)] for offset in range(args.batch_size)])
        if loss is not None:
            loss.backward()
            gradient_norm = torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0).item()
            optimizer.step()
            optimizer.zero_grad()
            recent.append(loss.item())
        if step % report_every == 0 and recent:
            log(step, loss=sum(recent) / len(recent), gradient_norm=gradient_norm)
            recent = []
        if stopping:
            print("Stopping: saving the adapter first.")
            break
        if step % eval_every == 0 or step == args.steps:
            validate(step)
            finish_checkpoint(step, model.save_pretrained)
    record_speed(step, started)
    if device == "cuda":
        usage["peak_memory_gb"] = torch.cuda.max_memory_allocated() / 1e9
    if stopping:
        finish_checkpoint(step, model.save_pretrained)

apple = platform.system() == "Darwin" and platform.machine() == "arm64"
resumes_peft = bool(resume) and (Path(resume) / "adapter_model.safetensors").exists()
if apple and not resumes_peft and importlib.util.find_spec("mlx_lm"):
    train_with_mlx()
else:
    train_with_peft()
history.close()
if stopping:
    sys.exit(143)
result = dict(usage)
if losses:
    result.update(validation_loss=losses[-1], validation_loss_before=losses[0])
(output / "metrics.json").write_text(json.dumps({name: value for name, value in result.items() if math.isfinite(value)}))
`.trim();
