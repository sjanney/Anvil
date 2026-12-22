import { expect, test } from "bun:test";
import { PROJECT_NAMES, RUNS } from "../../fixtures";
import { filterRuns } from "./filterRuns";

const ALL = { text: "", status: "all" as const, projectId: null };
const names = (filter: Partial<Parameters<typeof filterRuns>[1]>) =>
	filterRuns(RUNS, { ...ALL, ...filter }, PROJECT_NAMES).map(
		({ spec }) => spec.name,
	);

test("keeps every run without a filter", () => {
	expect(names({})).toHaveLength(RUNS.length);
});

test("finds a run by its command, project and state", () => {
	expect(names({ text: "PRETRAIN.py" })).toEqual([
		"TinyStories 15M from scratch",
	]);
	expect(names({ text: "tiny-stories" })).toEqual([
		"TinyStories 15M from scratch",
	]);
	expect(names({ status: "failed" })).toEqual([
		"Llama 3.2 3B · LoRA on support tickets",
	]);
	expect(names({ status: "active", projectId: "proj-tiny" })).toEqual([]);
});
