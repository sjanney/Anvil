import { z } from "zod";
import { loraRecipe } from "./lora-recipe";

const START = "\nis_file = ";
const END = "\ndef shared_start(";

/** The part of the recipe that reads and converts rows, so the check and the training agree. */
function recipeReader() {
	const from = loraRecipe.indexOf(START);
	const to = loraRecipe.indexOf(END);
	if (from < 0 || to < from)
		throw new Error("The recipe has no part that reads the dataset.");
	return loraRecipe.slice(from, to);
}

/** Prints a JSON report about a dataset. Arguments: the dataset, and the tokens at which a run cuts a row. */
export const datasetCheckScript = `
import hashlib
import importlib.util
import json
import re
import sys
from collections import Counter
from itertools import islice
from pathlib import Path
from types import SimpleNamespace

args = SimpleNamespace(dataset=sys.argv[1], examples=1000)
if importlib.util.find_spec("datasets") is None:
    print(json.dumps({"state": "no-packages"}))
    sys.exit(0)
${recipeReader()}
${String.raw`
EXAMPLES = 5
# A token is often about 4 letters.
LONG = 4 * int(sys.argv[2])
PRIVATE = {
    "email": re.compile(r"[\w.+-]+@[\w-]+\.[a-zA-Z]{2,}"),
    "api_key": re.compile(r"\b(?:sk-[\w-]{20,}|gh[pousr]_\w{30,}|github_pat_\w{30,}|hf_\w{30,}|AKIA[A-Z0-9]{16}|xox[abprs]-[\w-]{20,})|-----BEGIN [A-Z ]*PRIVATE KEY-----"),
}
CARD = re.compile(r"\b\d(?:[ -]?\d){12,18}\b")

def is_card(text):
    digits = [int(letter) for letter in text if letter.isdigit()]
    double = [digit if at % 2 == 0 else sum(divmod(digit * 2, 10)) for at, digit in enumerate(reversed(digits))]
    return digits[0] in (3, 4, 5, 6) and sum(double) % 10 == 0

found = Counter()
where = {}

def add(problem, at):
    found[problem] += 1
    if found[problem] <= EXAMPLES:
        where.setdefault(problem, []).append(at)

rows, usable, short = 0, 0, 0
seen, answers = set(), Counter()
try:
    data = read_rows(None)
except Exception as error:
    while error.__cause__ or error.__context__:
        error = error.__cause__ or error.__context__
    sys.exit(str(error) or type(error).__name__)
for at, row in enumerate(data, 1):
    rows += 1
    example, reason = convert(row)
    if reason:
        add(reason, at)
        continue
    usable += 1
    key = content_hash(example)
    is_copy = key in seen
    if is_copy:
        add("copy", at)
    seen.add(key)
    text = example if isinstance(example, str) else "\n".join(turn["content"] for turn in example)
    if len(text) > LONG:
        add("long", at)
    for kind, pattern in PRIVATE.items():
        if pattern.search(text):
            add(kind, at)
    if any(is_card(match.group()) for match in CARD.finditer(text)):
        add("card", at)
    if not isinstance(example, str) and not is_copy:
        answer = example[-1]["content"].strip()
        if len(answer) <= 40:
            short += 1
            answers[answer] += 1

# Few different answers, each used often, are labels. Copies do not count.
labels = answers.most_common() if short == len(seen) and short >= 20 and 1 < len(answers) <= min(20, short // 5) else []
print(json.dumps({
    "state": "checked",
    "rows": rows,
    "usable": usable,
    "limited": not is_file and rows >= STREAM_ROWS,
    "problems": [{"kind": kind, "rows": count, "examples": where[kind]} for kind, count in found.most_common()],
    "labels": [{"label": label, "rows": count} for label, count in labels],
}))
`}`;

export const datasetCheckSchema = z.discriminatedUnion("state", [
	z.object({ state: z.literal("no-packages") }),
	z.object({
		state: z.literal("checked"),
		rows: z.number(),
		/** The rows that the recipe can train on. */
		usable: z.number(),
		/** The dataset has more rows, which were not read. */
		limited: z.boolean(),
		problems: z.array(
			z.object({
				/** Why the recipe leaves the rows out, or what is wrong with them. */
				kind: z.string(),
				rows: z.number(),
				/** Numbers of the first rows. The first row of the data is 1. */
				examples: z.array(z.number()),
			}),
		),
		/** Set when each answer is one of a few labels. The most used is first. */
		labels: z.array(z.object({ label: z.string(), rows: z.number() })),
	}),
]);

export type DatasetCheck = z.infer<typeof datasetCheckSchema>;
