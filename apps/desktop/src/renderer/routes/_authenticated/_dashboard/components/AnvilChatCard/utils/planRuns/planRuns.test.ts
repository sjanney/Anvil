import { expect, test } from "bun:test";
import { runSpecSchema } from "@anvil/core";
import { planDuration, planRuns } from "./planRuns";

const MINUTE = 60_000;
const run = (
	id: string,
	args: string[],
	minutes: number,
	gpuCount?: number,
) => ({
	id,
	status: "succeeded",
	startedAt: 1,
	finishedAt: 1 + minutes * MINUTE,
	spec: runSpecSchema.parse({
		version: 1,
		name: id,
		command: "python3",
		args,
		gpuCount,
	}),
});

test("plans seeds that did not run yet and scales time with the steps", () => {
	const base = run("rank-16", ["train.py", "--steps", "100"], 10);
	const repeat = {
		spec: { ...base.spec, args: ["train.py", "--steps", "300"], seed: 1 },
	};
	const planned = planRuns([base], { seeds: 2, args: { "--steps": "300" } }, [
		repeat,
	]);
	expect(planned.map(({ seed }) => seed)).toEqual([2, 3]);
	expect(planned[0]).toMatchObject({
		name: "rank-16 (steps 300)",
		args: ["train.py", "--steps", "300"],
		estimatedMs: 30 * MINUTE,
	});
});

test("only GPU runs share the machine", () => {
	const plan = (gpus?: number) =>
		planRuns(
			[run("a", [], 30, gpus), run("b", [], 10, gpus)],
			{ seeds: 2, args: {} },
			[],
		);
	expect(planDuration(plan(), 2)?.doneInMs).toBe(80 * MINUTE);
	expect(planDuration(plan(1), 2)).toEqual({
		doneInMs: 40 * MINUTE,
		computeMs: 80 * MINUTE,
	});
	const failed = { ...run("c", [], 5), status: "failed" };
	expect(
		planDuration(planRuns([failed], { seeds: 1, args: {} }, []), 2),
	).toBeNull();
});
