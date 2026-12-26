"""Train a small next-character model on Shakespeare. It needs only NumPy."""

import argparse
import json
import os
import time
from pathlib import Path

import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument("--context", type=int, default=8, help="characters it can see")
parser.add_argument("--hidden", type=int, default=128)
parser.add_argument("--embed", type=int, default=16)
parser.add_argument("--lr", type=float, default=0.004)
parser.add_argument("--dropout", type=float, default=0.0)
parser.add_argument("--steps", type=int, default=6000)
parser.add_argument("--batch", type=int, default=128)
args = parser.parse_args()

seed = int(os.environ.get("ANVIL_SEED", "0"))
rng = np.random.default_rng(seed)
out = Path(os.environ.get("ANVIL_RUN_DIR", "out"))
(out / "checkpoints").mkdir(parents=True, exist_ok=True)

text = Path("data/shakespeare.txt").read_text()
chars = sorted(set(text))
lookup = {c: i for i, c in enumerate(chars)}
data = np.array([lookup[c] for c in text], dtype=np.int64)
split = int(len(data) * 0.9)
train, held_out = data[:split], data[split:]
V, C, E, H = len(chars), args.context, args.embed, args.hidden

p = {
    "emb": rng.normal(0, 0.1, (V, E)),
    "w1": rng.normal(0, 1 / np.sqrt(C * E), (C * E, H)),
    "b1": np.zeros(H),
    "w2": rng.normal(0, 0.01, (H, V)),
    "b2": np.zeros(V),
}
p = {k: v.astype(np.float32) for k, v in p.items()}
m = {k: np.zeros_like(v) for k, v in p.items()}
s = {k: np.zeros_like(v) for k, v in p.items()}


def batch(source, starts):
    x = source[starts[:, None] + np.arange(C)]
    return x, source[starts + C]


def forward(x, y, drop=None):
    e = p["emb"][x].reshape(len(x), -1)
    h = np.tanh(e @ p["w1"] + p["b1"])
    if drop is not None:
        h = h * drop
    logits = h @ p["w2"] + p["b2"]
    logits -= logits.max(1, keepdims=True)
    q = np.exp(logits)
    q /= q.sum(1, keepdims=True)
    return e, h, q, -np.log(q[np.arange(len(y)), y] + 1e-9).mean()


# The same held-out characters for every run, whatever the seed is.
val = np.random.default_rng(1234).integers(0, len(held_out) - 16 - 1, 20000)


def validation_loss():
    # Predict the same characters for every context length.
    x = held_out[(val + 16 - C)[:, None] + np.arange(C)]
    return float(forward(x, held_out[val + 16])[3])


log = (out / "metrics.jsonl").open("w")
recent = []
start = time.time()
for step in range(1, args.steps + 1):
    x, y = batch(train, rng.integers(0, len(train) - C - 1, args.batch))
    drop = None
    if args.dropout:
        keep = 1 - args.dropout
        drop = (rng.random((args.batch, H)) < keep).astype(np.float32) / keep
    e, h, q, loss = forward(x, y, drop)
    recent.append(loss)
    q[np.arange(len(y)), y] -= 1
    q /= len(y)
    dh = q @ p["w2"].T
    if drop is not None:
        dh *= drop
    raw = h / drop.clip(1) if drop is not None else h
    dz = dh * (1 - raw**2)
    g = {"w2": h.T @ q, "b2": q.sum(0), "w1": e.T @ dz, "b1": dz.sum(0)}
    g["emb"] = np.zeros_like(p["emb"])
    np.add.at(g["emb"], x.reshape(-1), (dz @ p["w1"].T).reshape(-1, E))
    for k in p:
        m[k] = 0.9 * m[k] + 0.1 * g[k]
        s[k] = 0.99 * s[k] + 0.01 * g[k] ** 2
        lr = args.lr * (1 - 0.9 * step / args.steps)
        p[k] -= (lr * (m[k] / (1 - 0.9**step)) / (np.sqrt(s[k] / (1 - 0.99**step)) + 1e-8)).astype(np.float32)
    if step % 50 == 0 or step == 1:
        row = {"step": step, "loss": float(np.mean(recent[-50:]))}
        if step % 200 == 0 or step == 1:
            row["validation_loss"] = validation_loss()
        log.write(json.dumps(row) + "\n")
        log.flush()
        print(f"step {step} loss {row['loss']:.4f}", flush=True)

final = validation_loss()
np.savez(out / "checkpoints" / f"step-{args.steps}.npz", **p)
(out / "metrics.json").write_text(json.dumps({"loss": float(np.mean(recent[-50:])), "validation_loss": final}))
print(f"validation loss {final:.4f} after {time.time() - start:.1f}s")
