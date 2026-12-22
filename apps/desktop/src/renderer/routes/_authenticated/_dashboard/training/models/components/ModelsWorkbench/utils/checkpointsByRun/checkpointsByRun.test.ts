import { expect, it } from "bun:test";
import { checkpointsByRun } from "./checkpointsByRun";

it("adds up the checkpoints of each run and keeps the order", () => {
	const saved = (runId: string, sizeBytes: number) => ({
		runId,
		runName: `Run ${runId}`,
		sizeBytes,
	});
	expect(
		checkpointsByRun([saved("b", 5), saved("a", 1), saved("b", 7)]),
	).toEqual([
		{ runId: "b", runName: "Run b", count: 2, sizeBytes: 12 },
		{ runId: "a", runName: "Run a", count: 1, sizeBytes: 1 },
	]);
});
