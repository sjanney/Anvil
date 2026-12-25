"""A tiny network for the lessons. Python 3 only: no packages, no download, a few seconds.

It learns to tell two groups of points apart. The points are made up, so any
number of examples and mistakes is possible. The validation points are the same
in every run and have no mistakes.
"""

import argparse
import json
import math
import os
import random
import signal
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("--learning-rate", type=float, default=0.3)
parser.add_argument("--steps", type=int, default=2000)
parser.add_argument("--examples", type=int, default=400)
parser.add_argument("--mistakes", type=float, default=0.0, help="share of training examples with the wrong answer")
parser.add_argument("--width", type=int, default=16, help="size of the network")
args = parser.parse_args()

BATCH = 16
VALIDATION_SEED = "validation"
output = Path(os.environ.get("ANVIL_RUN_DIR") or "lesson-run")
checkpoints = output / "checkpoints"
checkpoints.mkdir(parents=True, exist_ok=True)
seed = int(os.environ.get("ANVIL_SEED") or 0)
stopping = False


def request_stop(*_):
    global stopping
    stopping = True


signal.signal(signal.SIGTERM, request_stop)


def points(count, seed, mistakes=0.0):
    """Two half circles that reach into each other, with some spread."""
    source = random.Random(seed)
    rows = []
    for at in range(count):
        group, angle = at % 2, source.uniform(0, math.pi)
        x, y = math.cos(angle), math.sin(angle)
        if group:
            x, y = 1 - x, 0.5 - y
        answer = 1 - group if source.random() < mistakes else group
        rows.append((x + source.gauss(0, 0.2), y + source.gauss(0, 0.2), answer))
    return rows


def forward(model, x, y):
    hidden = [math.tanh(a * x + b * y + c) for a, b, c, _ in model["units"]]
    score = model["bias"] + sum(h * unit[3] for h, unit in zip(hidden, model["units"]))
    return hidden, score


def loss_of(score, answer):
    # log(1 + e^s) - s * answer, in a form that does not overflow
    return max(score, 0) - score * answer + math.log1p(math.exp(-abs(score)))


def evaluate(model, rows):
    scores = [(forward(model, x, y)[1], answer) for x, y, answer in rows]
    loss = sum(loss_of(score, answer) for score, answer in scores) / len(rows)
    correct = sum((score > 0) == bool(answer) for score, answer in scores)
    return loss, correct / len(rows)


def train_step(model, batch):
    units = model["units"]
    changes, bias_change = [[0.0] * 4 for _ in units], 0.0
    for x, y, answer in batch:
        hidden, score = forward(model, x, y)
        error = 1 / (1 + math.exp(-max(-60, min(60, score)))) - answer
        bias_change += error
        for change, unit, h in zip(changes, units, hidden):
            back = error * unit[3] * (1 - h * h)
            change[0] += back * x
            change[1] += back * y
            change[2] += back
            change[3] += error * h
    rate = args.learning_rate / len(batch)
    model["bias"] -= rate * bias_change
    for change, unit in zip(changes, units):
        for at in range(4):
            unit[at] -= rate * change[at]


def save(step):
    final = checkpoints / f"step-{step}.json"
    partial = checkpoints / f".step-{step}.partial"
    partial.write_text(json.dumps({"step": step, "model": model}))
    partial.rename(final)


training = points(args.examples, f"training:{seed}", args.mistakes)
validation = points(400, VALIDATION_SEED)
start = 0
if resume := os.environ.get("ANVIL_RESUME_FROM"):
    state = json.loads(Path(resume).read_text())
    model, start = state["model"], state["step"]
else:
    source = random.Random(f"model:{seed}")
    model = {"bias": 0.0, "units": [[source.gauss(0, 2), source.gauss(0, 2), source.gauss(0, 1), source.gauss(0, 0.3) / math.sqrt(args.width)] for _ in range(args.width)]}

every = max(1, args.steps // 40)
best = (math.inf, start)
for step in range(start, args.steps + 1):
    if step > start:
        # The step and the seed choose the batch, so a resumed run continues in the data.
        train_step(model, random.Random(f"{seed}:{step}").sample(training, min(BATCH, len(training))))
    if step % every == 0 or step == args.steps or stopping:
        loss, _ = evaluate(model, training)
        validation_loss, accuracy = evaluate(model, validation)
        best = min(best, (validation_loss, step))
        with (output / "metrics.jsonl").open("a") as file:
            file.write(json.dumps({"step": step, "loss": loss, "validation_loss": validation_loss, "validation_accuracy": accuracy}) + "\n")
        print(f"step {step}: training loss {loss:.3f}, validation loss {validation_loss:.3f}, {accuracy:.1%} correct", flush=True)
    if stopping:
        break

save(step)
if not stopping:
    (output / "metrics.json").write_text(json.dumps({
        "loss": loss,
        "validation_loss": validation_loss,
        "validation_accuracy": accuracy,
        "best_validation_loss": best[0],
        "best_step": best[1],
    }))
