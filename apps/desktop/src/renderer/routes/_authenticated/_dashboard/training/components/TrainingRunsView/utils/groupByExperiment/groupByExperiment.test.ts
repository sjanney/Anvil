import { expect, test } from "bun:test";
import { RUNS } from "../../../../fixtures";
import type { TrainingRunRow } from "../../types";
import { groupByExperiment } from "./groupByExperiment";

test("keeps the runs of an experiment together at its newest run", () => {
	const run = (id: string, experimentId?: string) =>
		({ ...RUNS[0], id, experimentId }) as TrainingRunRow;
	const groups = groupByExperiment(
		[run("a"), run("b", "x"), run("c"), run("d", "x"), run("e", "gone")],
		new Map([["x", "Lower the loss"]]),
	);
	expect(
		groups.map(({ goal, runs }) => [goal, runs.map(({ id }) => id)]),
	).toEqual([
		[null, ["a"]],
		["Lower the loss", ["b", "d"]],
		[null, ["c", "e"]],
	]);
});
