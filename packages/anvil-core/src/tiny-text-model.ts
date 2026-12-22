import { type RunSpec, runSpecSchema, SMALL_RUN_DISK_GIB } from "./run-spec";

const tinyTextModel = String.raw`
import json
import math
import os
from collections import Counter
from pathlib import Path

train = [
    "the small model reads a sentence.",
    "the small model learns from text.",
    "a sentence has words and spaces.",
    "training starts with an empty model.",
    "the model predicts the next letter.",
]
validation = [
    "the model reads text.",
    "a small model predicts a letter.",
]
alphabet = sorted(set("".join(train + validation)))
tokens = {char: index for index, char in enumerate(alphabet)}

def pairs(lines):
    return Counter((tokens[a], tokens[b]) for line in lines for a, b in zip(line, line[1:]))

train_pairs, validation_pairs = pairs(train), pairs(validation)
row_totals = Counter()
for (source, _), count in train_pairs.items():
    row_totals[source] += count

# Each row learns a probability distribution for the next character.
weights = [[0.0 for _ in alphabet] for _ in alphabet]

def probabilities(row):
    maximum = max(row)
    values = [math.exp(value - maximum) for value in row]
    total = sum(values)
    return [value / total for value in values]

def loss(distributions, examples):
    return -sum(count * math.log(distributions[a][b]) for (a, b), count in examples.items()) / sum(examples.values())

output = Path(os.environ["ANVIL_RUN_DIR"])
with (output / "metrics.jsonl").open("w") as history:
    for step in range(1, 61):
        for source, row in enumerate(weights):
            total = row_totals[source]
            if total:
                for target, probability in enumerate(probabilities(row)):
                    observed = train_pairs[source, target] / total
                    row[target] += 0.25 * (observed - probability)
        distributions = [probabilities(row) for row in weights]
        history.write(json.dumps({
            "step": step,
            "loss": loss(distributions, train_pairs),
            "validation_loss": loss(distributions, validation_pairs),
        }) + "\n")
        history.flush()

checkpoints = output / "checkpoints"
checkpoints.mkdir(exist_ok=True)
(checkpoints / "bigram.json").write_text(json.dumps({"alphabet": alphabet, "weights": weights}))
(output / "metrics.json").write_text(json.dumps({
    "loss": loss(distributions, train_pairs),
    "validation_loss": loss(distributions, validation_pairs),
}))
`.trim();

export function tinyTextModelSpec(name: string, interpreter = "python3") {
	return runSpecSchema.parse({
		version: 1,
		name,
		command: interpreter,
		args: ["-u", "-c", tinyTextModel],
		limits: { minFreeDiskGiB: SMALL_RUN_DISK_GIB },
	});
}

export function isTinyTextModelSpec(spec: RunSpec): boolean {
	return (
		spec.args.length === 3 &&
		spec.args[0] === "-u" &&
		spec.args[1] === "-c" &&
		spec.args[2] === tinyTextModel
	);
}
