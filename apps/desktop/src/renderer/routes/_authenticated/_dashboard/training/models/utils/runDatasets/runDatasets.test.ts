import { describe, expect, it } from "bun:test";
import { isHubDataset, runDatasets } from "./runDatasets";

const run = (dataset: string | undefined, args: string[] = []) => ({
	configuration: { recipe: "project-script" as const, dataset },
	spec: {
		version: 1 as const,
		name: "run",
		command: "python3",
		args,
		gpuIds: [],
	},
});

describe("runDatasets", () => {
	it("lists each dataset once, from the configuration or the arguments", () => {
		expect(
			runDatasets([
				run("data/train.jsonl"),
				run(undefined, ["--dataset=openai/gsm8k"]),
				run("data/train.jsonl"),
				run(undefined),
			]),
		).toEqual(["data/train.jsonl", "openai/gsm8k"]);
	});
});

describe("isHubDataset", () => {
	it.each([
		["openai/gsm8k", true],
		["data/train.jsonl", false],
		["Synthetic line", false],
		["a/b/c", false],
	])("%s: %s", (id, expected) => {
		expect(isHubDataset(id)).toBe(expected);
	});
});
