import { expect, test } from "bun:test";
import { parseChatCard } from "./chat-card";
import { unusedSeeds, withArguments } from "./run-plan";

const run = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";

test("reads each card and fills in its defaults", () => {
	expect(
		parseChatCard(
			JSON.stringify({ card: "plan", runs: [run], args: { "--steps": 900 } }),
		),
	).toEqual({
		card: "plan",
		runs: [run],
		seeds: 2,
		args: { "--steps": "900" },
	});
	for (const card of [
		{ card: "compare", runs: [run, other], from_step: 600 },
		{ card: "seeds", experiment: run },
		{ card: "answers", run, against: other, show: "worse" },
		{ card: "dataset", file: "data/train.jsonl", max_tokens: 512 },
	])
		expect(parseChatCard(JSON.stringify(card))).toEqual(card as never);
});

test("a block that is not a valid card gives null", () => {
	for (const text of [
		'{"card":"compare","runs":[',
		'{"card":"pie"}',
		'{"card":"compare","runs":["rank-16"]}',
		'{"card":"seeds"}',
		`{"card":"plan","runs":["${run}"],"args":{"rm -rf":"1"}}`,
	])
		expect(parseChatCard(text)).toBeNull();
});

test("flags change in place, and new ones go last", () => {
	expect(
		withArguments(["train.py", "--steps", "200", "--rank=8"], {
			"--steps": "900",
			"--rank": "16",
			"--lr": "0.1",
		}),
	).toEqual(["train.py", "--steps", "900", "--rank=16", "--lr", "0.1"]);
});

test("new seeds skip the ones that ran, and a run without a seed used 0", () => {
	expect(unusedSeeds([{}, { seed: 1 }, { seed: 3 }], 3)).toEqual([2, 4, 5]);
});
