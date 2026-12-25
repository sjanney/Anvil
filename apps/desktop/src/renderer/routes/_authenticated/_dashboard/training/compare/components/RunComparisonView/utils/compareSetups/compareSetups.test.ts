import { expect, test } from "bun:test";
import type { RunRecord } from "../../../../../types";
import { compareSetups } from "./compareSetups";

const run = (rate: string, seed: number, loss: number) =>
	({
		spec: { name: rate, command: "python3", args: ["train.py", rate], seed },
		artifacts: { metrics: { validation_loss: loss } },
	}) as unknown as RunRecord;
const verdict = (...runs: RunRecord[]) =>
	compareSetups(runs, "validation_loss")?.verdict;

test("runs that differ only in the seed count as one setup", () => {
	const result = compareSetups(
		[run("a", 0, 0.4), run("a", 1, 0.6)],
		"validation_loss",
	);
	expect(result?.verdict).toBe("single");
	expect(result?.setups[0]).toMatchObject({ runs: 2, mean: 0.5, best: 0.4 });
});

test("calls a winner only when the gap is larger than seeds can explain", () => {
	expect(
		verdict(
			run("a", 0, 0.4),
			run("a", 1, 0.41),
			run("b", 0, 0.65),
			run("b", 1, 0.67),
		),
	).toBe("better");
	expect(
		verdict(
			run("a", 0, 0.4),
			run("a", 1, 0.5),
			run("b", 0, 0.51),
			run("b", 1, 0.6),
		),
	).toBe("close");
	expect(
		verdict(
			run("a", 0, 0.4),
			run("a", 1, 0.65),
			run("b", 0, 0.6),
			run("b", 1, 0.7),
		),
	).toBe("close");
	expect(verdict(run("a", 0, 0.4), run("b", 0, 0.6))).toBe("repeat");
	expect(verdict(run("a", 0, 0.4), run("b", 0, 0.401))).toBe("close");
});
