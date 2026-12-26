import {
	ANSWER_COLUMNS,
	CHAT_COLUMNS,
	QUESTION_COLUMNS,
} from "./dataset-format";

/**
 * Trains a LoRA adapter with MLX on Apple chips, or with PEFT on CUDA and CPU.
 * It holds out examples and measures the model before the first step, so the
 * result shows what the training changed. One loop serves both, so a seed, a
 * checkpoint and a resume mean the same on each.
 */
export const loraRecipe = String.raw`
import argparse
import hashlib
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
from collections import Counter
from itertools import islice
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("--model", required=True)
parser.add_argument("--dataset", required=True)
parser.add_argument("--steps", type=int, default=200)
parser.add_argument("--examples", type=int, default=1000)
parser.add_argument("--batch-size", type=int, default=4)
parser.add_argument("--accumulate", type=int, default=1)
parser.add_argument("--rank", type=int, default=16)
parser.add_argument("--learning-rate", type=float, default=2e-4)
parser.add_argument("--max-length", type=int, default=512)
args = parser.parse_args()

output = Path(os.environ["ANVIL_RUN_DIR"])
checkpoints = output / "checkpoints"
checkpoints.mkdir(exist_ok=True)
seed = int(os.environ.get("ANVIL_SEED") or 0)
resume = os.environ.get("ANVIL_RESUME_FROM")
pinned = json.loads(os.environ.get("ANVIL_PINNED_REVISIONS") or "{}")
stopping = False

def request_stop(*_):
    global stopping
    stopping = True

signal.signal(signal.SIGTERM, request_stop)

history = []

def log(step, **values):
    history.append(json.dumps({"step": step, **values}))
    with (output / "metrics.jsonl").open("a") as file:
        file.write(history[-1] + "\n")
    print(f"step {step}/{args.steps}: " + ", ".join(f"{name} {value:.4g}" for name, value in values.items()), flush=True)

def resolve_revision(kind, repo):
    """The commit that Hugging Face serves, or the one that the earlier run used."""
    wanted = pinned.get(kind) or {}
    wanted = wanted.get("revision") if wanted.get("id") == repo else None
    try:
        from huggingface_hub import snapshot_download
        return Path(snapshot_download(
            repo, repo_type=kind, revision=wanted,
            allow_patterns=["config.json" if kind == "model" else "README.md"],
        )).name
    except Exception as error:
        print(f"Could not read the version of {repo}: {error}")
        return wanted

is_file = Path(args.dataset).suffix in {".jsonl", ".json", ".csv", ".parquet"}
# A streamed dataset is read this far. The held-out rows come from these rows only.
STREAM_ROWS = 10_000

def read_rows(revision):
    from datasets import get_dataset_config_names, load_dataset
    path = Path(args.dataset)
    if is_file:
        if not path.exists():
            sys.exit(f"The dataset file does not exist: {path}")
        kind = "json" if path.suffix in {".jsonl", ".json"} else path.suffix[1:]
        # The rows stay on the disk. A list would hold the whole file in memory.
        return load_dataset(kind, data_files=str(path), split="train")
    name, _, config = args.dataset.partition(":")
    config = config or get_dataset_config_names(name, revision=revision)[0]
    rows = load_dataset(name, config, split="train", streaming=True, revision=revision)
    return list(islice(rows, max(STREAM_ROWS, args.examples * 5 // 4)))

QUESTIONS = ${JSON.stringify(QUESTION_COLUMNS)}
ANSWERS = ${JSON.stringify(ANSWER_COLUMNS)}
CHATS = ${JSON.stringify(CHAT_COLUMNS)}

def convert(row):
    """Returns (messages or text, None), or (None, why the row is left out)."""
    for name in CHATS:
        turns = row.get(name)
        if turns:
            if not isinstance(turns, list):
                return None, "broken_turns"
            messages = []
            for turn in turns:
                if not isinstance(turn, dict):
                    return None, "broken_turns"
                role = turn.get("role") or turn.get("from")
                role = {"human": "user", "gpt": "assistant"}.get(role, role)
                content = turn.get("content")
                content = turn.get("value") if content is None else content
                if not isinstance(role, str) or not isinstance(content, str):
                    return None, "broken_turns"
                if content.strip():
                    messages.append({"role": role, "content": content})
                elif role != "system":
                    return None, "empty_content"
            while messages and messages[-1]["role"] != "assistant":
                messages.pop()
            return (messages, None) if messages else (None, "no_answer")
    question = next((name for name in QUESTIONS if isinstance(row.get(name), str)), None)
    answer = next((name for name in ANSWERS if isinstance(row.get(name), str)), None)
    if question and answer:
        content = row[question]
        if question == "instruction" and row.get("input"):
            content += "\n\n" + str(row["input"])
        if not content.strip() or not row[answer].strip():
            return None, "empty_content"
        return [{"role": "user", "content": content}, {"role": "assistant", "content": row[answer]}], None
    if isinstance(row.get("text"), str):
        return (row["text"], None) if row["text"].strip() else (None, "empty_content")
    return None, "no_columns"

def content_hash(example):
    words = lambda text: " ".join(text.split())
    normal = words(example) if isinstance(example, str) else [[turn["role"], words(turn["content"])] for turn in example]
    return hashlib.sha256(json.dumps(normal).encode()).digest()

def shared_start(first, second):
    return next((at for at, (a, b) in enumerate(zip(first, second)) if a != b), min(len(first), len(second)))

def encode(tokenizer, example):
    """The sequences of one row. Each is (tokens, the positions that the model learns)."""
    eos = [] if tokenizer.eos_token_id is None else [tokenizer.eos_token_id]
    def plain(text):
        tokens = list(tokenizer.encode(text))
        return tokens if tokens[-1:] == eos else tokens + eos
    if isinstance(example, str):
        full = plain(example)
        parts = [(full, 0, len(full))]
    else:
        templated = bool(getattr(tokenizer, "chat_template", None))
        def render(turns, prompt=False):
            if templated:
                return list(tokenizer.apply_chat_template(turns, add_generation_prompt=prompt, return_dict=False))
            text = "".join(turn["content"] + "\n" for turn in turns)
            return list(tokenizer.encode(text if prompt else text[:-1]))
        full = render(example) if templated else plain("\n".join(turn["content"] for turn in example))
        parts = []
        for at, turn in enumerate(example):
            if turn["role"] != "assistant":
                continue
            end = len(example) == at + 1 and full or render(example[:at + 1])
            start = shared_start(render(example[:at], True), end) if at else 0
            parts.append((end, start, len(end)))
    sequences, shared = [], set()
    for tokens, start, stop in parts:
        learned = range(max(start, 1), min(stop, args.max_length))
        if tokens == full[:len(tokens)]:
            shared.update(learned)
        elif learned:
            # Some templates rewrite earlier turns, so this turn needs its own copy.
            sequences.append((tokens[:args.max_length], set(learned)))
    if shared:
        sequences.append((full[:args.max_length], shared))
    return sequences

def prepare(tokenizer, rows):
    skipped = Counter()
    keys = []
    for row in rows:
        example, reason = convert(row)
        if reason:
            skipped[reason] += 1
        keys.append(None if reason else content_hash(example))
    # The held-out rows are the ones with the lowest hashes, so the seed and the
    # number of examples cannot move a row from one side to the other.
    shared = keys if is_file else keys[:STREAM_ROWS]
    pool = sorted({key for key in shared if key})
    size = min(100, max(2, len(pool) // 10))
    limit = pool[:size][-1] if pool else b""
    held = [at for at, key in enumerate(shared) if key and key <= limit]
    others = [at for at, key in enumerate(keys) if key and key > limit]
    random.Random(seed).shuffle(others)

    def take(candidates, most):
        taken, sequences = [], []
        for at in candidates:
            if len(taken) == most:
                break
            example, _ = convert(rows[at])
            try:
                encoded = encode(tokenizer, example)
            except Exception as error:
                if not skipped["template_error"]:
                    print(f"The chat template refused a row: {error}")
                skipped["template_error"] += 1
                continue
            if encoded:
                taken.append(keys[at].hex())
                sequences.extend(encoded)
            else:
                skipped["too_long"] += 1
        return taken, sequences

    held_keys, validation = take(held, len(held))
    train_keys, train = take(others, args.examples)
    report = {
        "used": len(train_keys),
        "held_out": len(held_keys),
        "skipped": {reason: count for reason, count in skipped.items() if count},
        "held_out_fingerprint": hashlib.sha256("\n".join(sorted(held_keys)).encode()).hexdigest(),
    }
    return train, validation, report

def write_report(report):
    (output / "data_report.json").write_text(json.dumps(report))
    reasons = ", ".join(f"{count} {reason}" for reason, count in report["skipped"].items()) or "none"
    print(f"{report['used']} training rows, {report['held_out']} held-out rows. Left out: {reasons}.", flush=True)
    if report["used"] < 2 or report["held_out"] < 2:
        sys.exit(
            f"Not enough usable rows to train: {report['used']} for training and {report['held_out']} held out, and each needs 2 or more. "
            f"Left out: {reasons}. A row is too_long when no answer starts within {args.max_length} tokens. "
            "Use a text, messages, or prompt and completion column."
        )

def collate(sequences):
    longest = max(len(tokens) for tokens, _ in sequences)
    width = min(1 + 32 * ((longest + 30) // 32), args.max_length)
    ids = [tokens + [0] * (width - len(tokens)) for tokens, _ in sequences]
    learned = [[int(at in positions) for at in range(width)] for _, positions in sequences]
    return ids, learned

def train_batches(train):
    order = sorted(range(len(train)), key=lambda at: len(train[at][0]))
    size = min(args.batch_size, len(order))
    batches = [order[at:at + size] for at in range(0, len(order) - size + 1, size)]
    if len(order) % size:
        batches.append(order[-size:])
    return batches

def batches_of(train, batches, step):
    """The batches of one step. Their gradients count as one large batch."""
    first = (step - 1) * args.accumulate + 1
    return [batch_of(train, batches, first + at) for at in range(args.accumulate)]

def shares_of(step_batches):
    """The share of the learned tokens that each batch of a step has, so the loss is the mean over all of them."""
    learned = [sum(sum(row[1:]) for row in rows) for _, rows in step_batches]
    return [count / sum(learned) for count in learned]

def batch_of(train, batches, step):
    # Depends on the seed and the step alone, so a resumed run reads what comes next.
    epoch, at = divmod(step - 1, len(batches))
    order = list(range(len(batches)))
    random.Random(f"{seed}:{epoch}").shuffle(order)
    return [train[index] for index in batches[order[at]]]

eval_every = max(1, min(50, args.steps // 4))
report_every = max(1, min(5, args.steps // 20))

def require_number(value, what, step):
    if not math.isfinite(value):
        sys.exit(f"The {what} is not a number at step {step}. Anvil stopped the training and did not save this state. Lower the learning rate, or check the data.")

def fit(backend, train, validation):
    batches = train_batches(train)
    data = hashlib.sha256(json.dumps([tokens for tokens, _ in train]).encode()).hexdigest()
    start, recent, tokens = 0, [], 0
    if resume:
        state_file = Path(resume) / "training_state.json"
        if state_file.exists():
            state = json.loads(state_file.read_text())
            start, recent = state["step"], state["recent"]
            # An older checkpoint did not count them, and a part of the count would mislead.
            tokens = state.get("tokens")
            if start >= args.steps:
                sys.exit(f"This checkpoint already has {start} of {args.steps} steps, so there is nothing left to train.")
            backend.restore(Path(resume))
            if state["data"] != data:
                print("Warning: the training rows changed since the checkpoint, so the batches differ.")
            for line in (Path(resume) / "history.jsonl").read_text().splitlines():
                history.append(line)
            (output / "metrics.jsonl").write_text("".join(line + "\n" for line in history))
            print(f"Continuing from step {start}.")
        else:
            print("This checkpoint has no optimizer, step or data position. Its weights continue, but the optimizer is new and the step count starts again at 0.")

    def seen():
        return {} if tokens is None else {"trained_tokens": tokens}

    def validate(step):
        total, count = 0.0, 0
        for at in range(0, len(validation), args.batch_size):
            if stopping:
                return None
            loss, learned = backend.evaluate(*collate(validation[at:at + args.batch_size]))
            total += loss * learned
            count += learned
        require_number(total / count, "validation loss", step)
        log(step, validation_loss=total / count, **seen())
        return total / count

    def save(step, validation_loss):
        # A folder appears under its final name only when it is complete.
        partial, final = checkpoints / f".step-{step}", checkpoints / f"step-{step}"
        shutil.rmtree(partial, ignore_errors=True)
        partial.mkdir()
        backend.save(partial)
        (partial / "training_state.json").write_text(json.dumps({"step": step, "data": data, "recent": recent, "tokens": tokens}))
        (partial / "history.jsonl").write_text("".join(line + "\n" for line in history))
        (partial / "anvil_checkpoint.json").write_text(json.dumps({"step": step, "validation_loss": validation_loss}))
        shutil.rmtree(final, ignore_errors=True)
        partial.rename(final)

    if not start:
        validate(0)
    started, step = time.monotonic(), start
    read, training = 0, 0.0
    for step in range(start + 1, args.steps + 1):
        before = time.monotonic()
        step_batches = batches_of(train, batches, step)
        loss, norm = backend.step([collate(batch) for batch in step_batches])
        training += time.monotonic() - before
        size = sum(len(sequence) for batch in step_batches for sequence, _ in batch)
        read += size
        if tokens is not None:
            tokens += size
        require_number(loss, "training loss", step)
        require_number(norm, "gradient", step)
        recent.append(loss)
        if step % report_every == 0 or step == args.steps:
            log(step, loss=sum(recent) / len(recent), gradient_norm=norm, **seen())
            recent = []
        if stopping or step % eval_every == 0 or step == args.steps:
            # validate gives up when Anvil asks to stop, because it waits only a short time.
            save(step, validate(step))
            if stopping:
                print("Stopping: saved the adapter first.")
                break
    seconds = time.monotonic() - started
    usage = {"steps_per_minute": 60 * (step - start) / seconds} if step > start and seconds else {}
    if training:
        usage["trained_tokens_per_second"] = read / training
    return {**usage, **backend.usage()}

def load_data(tokenizer):
    model_revision = None if Path(args.model).exists() else resolve_revision("model", args.model)
    dataset_revision = None if is_file else resolve_revision("dataset", args.dataset.partition(":")[0])
    train, validation, report = prepare(tokenizer, read_rows(dataset_revision))
    report["model"] = {"id": args.model, "revision": model_revision}
    report["dataset"] = {"id": args.dataset.partition(":")[0], "revision": dataset_revision}
    write_report(report)
    return train, validation

def model_version():
    if Path(args.model).exists():
        return {}
    revision = resolve_revision("model", args.model)
    return {"revision": revision} if revision else {}

def mlx_backend():
    import mlx.core as mx
    import mlx.optimizers as optim
    from mlx import nn
    from mlx.utils import tree_flatten, tree_map, tree_unflatten
    from mlx_lm import load
    from mlx_lm.tuner.utils import linear_to_lora_layers

    mx.random.seed(seed)
    if mx.metal.is_available():
        mx.set_wired_limit(mx.device_info()["max_recommended_working_set_size"])
    version = model_version()
    model, tokenizer = load(args.model, **version)
    old = json.loads((Path(resume) / "adapter_config.json").read_text()) if resume else {}
    config = {
        "model": args.model, **version, "fine_tune_type": "lora",
        "num_layers": old.get("num_layers", len(model.layers)),
        "lora_parameters": {"rank": args.rank, "dropout": 0.0, "scale": 2.0},
    }
    model.freeze()
    linear_to_lora_layers(model, config["num_layers"], config["lora_parameters"])
    if resume:
        model.load_weights(str(Path(resume) / "adapters.safetensors"), strict=False)
    model.train()
    optimizer = optim.AdamW(learning_rate=args.learning_rate, weight_decay=0.01, bias_correction=True)

    def loss_of(model, ids, learned):
        # Half precision would round small losses to steps of about 0.06.
        logits = model(ids[:, :-1]).astype(mx.float32)
        values = nn.losses.cross_entropy(logits, ids[:, 1:]) * learned[:, 1:]
        count = learned[:, 1:].sum()
        return values.sum() / count, count

    grad = nn.value_and_grad(model, loss_of)

    class Backend:
        def step(self, batches):
            loss, gradients = 0.0, None
            for batch, share in zip(batches, shares_of(batches)):
                (value, _), new = grad(model, *map(mx.array, batch))
                if len(batches) > 1:
                    value, new = value * share, tree_map(lambda each: each * share, new)
                    gradients = new if gradients is None else tree_map(mx.add, gradients, new)
                    # Evaluated now, so that only one batch at a time is in memory.
                    mx.eval(value, gradients)
                else:
                    gradients = new
                loss += value.item()
            gradients, norm = optim.clip_grad_norm(gradients, 1.0)
            norm = norm.item()
            if math.isfinite(loss) and math.isfinite(norm):
                optimizer.update(model, gradients)
                mx.eval(model.parameters(), optimizer.state)
            return loss, norm

        def evaluate(self, ids, learned):
            model.eval()
            loss, count = loss_of(model, mx.array(ids), mx.array(learned))
            model.train()
            return loss.item(), count.item()

        def save(self, folder):
            mx.save_safetensors(str(folder / "adapters.safetensors"), dict(tree_flatten(model.trainable_parameters())))
            (folder / "adapter_config.json").write_text(json.dumps(config))
            mx.save_safetensors(str(folder / "optimizer.safetensors"), {**dict(tree_flatten(optimizer.state)), "random": mx.random.state[0]})

        def restore(self, folder):
            saved = mx.load(str(folder / "optimizer.safetensors"))
            mx.random.state[0] = saved.pop("random")
            optimizer.init(model.trainable_parameters())
            optimizer.state = tree_unflatten(list(saved.items()))

        def usage(self):
            return {"peak_memory_gb": mx.get_peak_memory() / 1e9}

    return Backend(), tokenizer

def peft_backend():
    import torch
    from peft import LoraConfig, PeftModel, get_peft_model
    from transformers import AutoModelForCausalLM, AutoTokenizer

    torch.manual_seed(seed)
    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    dtype = torch.float32 if device == "cpu" else torch.bfloat16
    print(f"Training on {device}")
    version = model_version()
    tokenizer = AutoTokenizer.from_pretrained(args.model, **version)
    base = AutoModelForCausalLM.from_pretrained(args.model, dtype=dtype, **version).to(device)
    base.config.use_cache = False
    if resume:
        model = PeftModel.from_pretrained(base, resume, is_trainable=True)
    else:
        # Every linear layer of every block, scale 2, as with MLX.
        model = get_peft_model(base, LoraConfig(
            r=args.rank, lora_alpha=2 * args.rank, target_modules="all-linear", task_type="CAUSAL_LM",
        ))
    model.print_trainable_parameters()
    model.train()
    trained = [p for p in model.parameters() if p.requires_grad]
    optimizer = torch.optim.AdamW(trained, lr=args.learning_rate, weight_decay=0.01)

    def loss_of(ids, learned):
        ids = torch.tensor(ids, device=device)
        labels = ids.masked_fill(torch.tensor(learned, device=device) == 0, -100)[:, 1:]
        logits = model(input_ids=ids).logits[:, :-1].float()
        loss = torch.nn.functional.cross_entropy(logits.flatten(0, 1), labels.flatten(), ignore_index=-100)
        return loss, int((labels != -100).sum())

    class Backend:
        def step(self, batches):
            total = 0.0
            for batch, share in zip(batches, shares_of(batches)):
                loss, _ = loss_of(*batch)
                loss = loss * share
                loss.backward()
                total += loss.item()
            norm = torch.nn.utils.clip_grad_norm_(trained, 1.0).item()
            if math.isfinite(total) and math.isfinite(norm):
                optimizer.step()
            optimizer.zero_grad()
            return total, norm

        def evaluate(self, ids, learned):
            model.eval()
            with torch.no_grad():
                loss, count = loss_of(ids, learned)
            model.train()
            return loss.item(), count

        def save(self, folder):
            model.save_pretrained(folder)
            torch.save({
                "optimizer": optimizer.state_dict(),
                "random": torch.get_rng_state(),
                "cuda_random": torch.cuda.get_rng_state_all() if device == "cuda" else [],
            }, folder / "optimizer.pt")

        def restore(self, folder):
            saved = torch.load(folder / "optimizer.pt", map_location="cpu", weights_only=True)
            optimizer.load_state_dict(saved["optimizer"])
            torch.set_rng_state(saved["random"])
            if device == "cuda" and saved["cuda_random"]:
                torch.cuda.set_rng_state_all(saved["cuda_random"])

        def usage(self):
            return {"peak_memory_gb": torch.cuda.max_memory_allocated() / 1e9} if device == "cuda" else {}

    return Backend(), tokenizer

def main():
    random.seed(seed)
    if importlib.util.find_spec("numpy"):
        import numpy
        numpy.random.seed(seed)
    (output / "metrics.jsonl").write_text("")
    apple = platform.system() == "Darwin" and platform.machine() == "arm64"
    resumes_peft = bool(resume) and (Path(resume) / "adapter_model.safetensors").exists()
    use_mlx = apple and not resumes_peft and importlib.util.find_spec("mlx_lm")
    backend, tokenizer = mlx_backend() if use_mlx else peft_backend()
    train, validation = load_data(tokenizer)
    result = fit(backend, train, validation)
    if stopping:
        sys.exit(143)
    losses = [json.loads(line) for line in history]
    losses = [entry["validation_loss"] for entry in losses if "validation_loss" in entry]
    if losses:
        result.update(validation_loss=losses[-1], validation_loss_before=losses[0])
    (output / "metrics.json").write_text(json.dumps(result))

# Tests load the functions above without training.
if __name__ == "__main__":
    main()
`.trim();
