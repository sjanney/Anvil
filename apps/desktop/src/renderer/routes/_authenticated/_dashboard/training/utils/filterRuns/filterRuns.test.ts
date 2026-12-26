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

test("does not search inside a script that the command carries", () => {
	const [run] = RUNS;
	if (!run) throw new Error("No sample run.");
	const scripted = {
		...run,
		spec: {
			...run.spec,
			args: ["-u", "-c", "import chat\nprint(chat)", "--steps=200"],
		},
	};
	const find = (text: string) =>
		filterRuns([scripted], { ...ALL, text }, PROJECT_NAMES);
	expect(find("chat")).toEqual([]);
	expect(find("steps=200")).toHaveLength(1);
});

test("finds runs by tag, and shows archived ones only when asked", () => {
	const [first, second] = RUNS;
	if (!first || !second) throw new Error("No sample runs.");
	const runs = [
		{ ...first, id: "tagged", tags: ["support"] },
		{ ...second, id: "hidden", tags: ["support"], archivedAt: 1 },
		{ ...second, id: "plain" },
	];
	const ids = (filter: object) =>
		filterRuns(runs, { ...ALL, ...filter }, PROJECT_NAMES).map(({ id }) => id);
	expect(ids({})).toEqual(["tagged", "plain"]);
	expect(ids({ text: "supp", tag: "support" })).toEqual(["tagged"]);
	expect(ids({ status: "archived" })).toEqual(["hidden"]);
});
