import { describe, expect, test } from "bun:test";
import { groupRuns } from "./groupRuns";

const NOW = 1_000_000_000;
const run = (id: string, over: object = {}) => ({
	id,
	projectId: "p",
	status: "succeeded" as const,
	createdAt: NOW - 1000,
	finishedAt: NOW - 500,
	...over,
});
const experiment = (id: string, status: string) => ({
	id,
	projectId: "p",
	goal: id,
	maxRuns: 10,
	status,
});
const shape = (groups: ReturnType<typeof groupRuns>) =>
	groups.map((group) => [
		group.kind === "experiment" ? group.experiment.id : group.kind,
		group.runs.map(({ id }) => id).join(" "),
	]);

describe("groupRuns", () => {
	test("puts problems first, then current work, open experiments and history", () => {
		const groups = groupRuns(
			[
				run("failed", { status: "failed", projectId: "q" }),
				run("queued", { status: "queued", finishedAt: null }),
				run("running", { status: "running", finishedAt: null }),
				run("trial", { experimentId: "open" }),
				run("old-trial", { experimentId: "ended" }),
				run("done"),
			],
			[experiment("ended", "finished"), experiment("open", "active")],
			NOW,
		);
		expect(shape(groups)).toEqual([
			["needs-you", "failed"],
			["now", "running queued"],
			["open", "trial"],
			["earlier", "done"],
			["ended", "old-trial"],
		]);
	});

	test("shows an open experiment before its first run, but no other empty group", () => {
		expect(
			shape(
				groupRuns(
					[],
					[experiment("open", "active"), experiment("ended", "stopped")],
					NOW,
				),
			),
		).toEqual([["open", ""]]);
	});

	test("keeps pinned runs at the top, but a problem comes first", () => {
		const groups = groupRuns(
			[
				run("failed", { status: "failed", pinnedAt: 3 }),
				run("done"),
				run("first", { pinnedAt: 1, projectId: "q" }),
				run("second", { pinnedAt: 2, experimentId: "open" }),
			],
			[experiment("open", "active")],
			NOW,
		);
		expect(shape(groups)).toEqual([
			["needs-you", "failed"],
			["pinned", "second first"],
			["open", ""],
			["earlier", "done"],
		]);
	});

	test("a failure that the person dismissed goes back to its place", () => {
		const failed = run("failed", { status: "failed" });
		expect(shape(groupRuns([failed], [], NOW, ["failed"]))).toEqual([
			["earlier", "failed"],
		]);
	});

	test("lists a run of an unknown experiment with the others", () => {
		expect(
			shape(groupRuns([run("orphan", { experimentId: "gone" })], [], NOW)),
		).toEqual([["earlier", "orphan"]]);
	});
});

test("puts a run that does not answer with the ones that need a person", () => {
	const lost = {
		id: "lost",
		projectId: "project",
		status: "running" as const,
		createdAt: 1,
		finishedAt: null,
		contactLostAt: 2,
	};
	expect(groupRuns([lost], [], 3)).toEqual([
		{ kind: "needs-you", runs: [lost] },
	]);
});
