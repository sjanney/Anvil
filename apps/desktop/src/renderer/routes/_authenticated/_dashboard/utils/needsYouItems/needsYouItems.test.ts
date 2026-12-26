import { expect, test } from "bun:test";
import { runsThatNeedYou } from "../runsThatNeedYou";
import { needsYouItems } from "./needsYouItems";

const projectId = "project";
const task = {
	id: "task",
	title: "Write the test",
	status: "blocked" as const,
	startedAt: 1,
	workerState: null,
	waitReason: null,
};
const input = {
	proposals: [{ id: "plan", projectId, spec: { name: "Paid run" } }],
	experiments: [
		{ id: "a", projectId, goal: "Works", status: "active", stalledAt: null },
		{ id: "b", projectId, goal: "Stalled", status: "active", stalledAt: 5 },
		{ id: "c", projectId, goal: "Ended", status: "finished", stalledAt: 5 },
	],
	teams: [
		{ id: "team", projectId, waitingTasks: [task] },
		{ id: "from an older host", projectId },
	],
};
const titles = (over: object = {}) =>
	needsYouItems({ ...input, ...over }).map(({ title }) => title);

test("lists plans, waiting tasks and stalled experiments", () => {
	expect(titles()).toEqual(["Paid run", "Write the test", "Stalled"]);
});

test("a dismissed item comes back with its next problem, and a plan always stays", () => {
	const dismissed = needsYouItems(input).map(({ key }) => key);
	expect(titles({ dismissed })).toEqual(["Paid run"]);
	expect(
		titles({
			dismissed,
			teams: [
				{ id: "team", projectId, waitingTasks: [{ ...task, startedAt: 9 }] },
			],
		}),
	).toEqual(["Paid run", "Write the test"]);
});

test("a failed run can be dismissed, but not one that may still train", () => {
	const run = { projectId, createdAt: 1, finishedAt: null };
	const runs = [
		{ ...run, id: "failed", status: "failed" as const },
		{ ...run, id: "lost", status: "running" as const, contactLostAt: 1 },
	];
	const ids = (dismissed: string[]) =>
		runsThatNeedYou(runs, 2, dismissed).map(({ id }) => id);
	expect(ids([])).toEqual(["lost", "failed"]);
	expect(ids(["lost", "failed"])).toEqual(["lost"]);
});
