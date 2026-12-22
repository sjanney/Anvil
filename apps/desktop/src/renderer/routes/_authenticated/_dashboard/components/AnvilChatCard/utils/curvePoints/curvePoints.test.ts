import { expect, test } from "bun:test";
import type { RunMetricSample } from "@anvil/core";
import { curvePoints, valueNear } from "./curvePoints";

test("joins runs that log at different steps", () => {
	const runs: RunMetricSample[][] = [
		[
			{ step: 10, values: { loss: 3 } },
			{ step: 20, values: { loss: 2 } },
		],
		[
			{ step: 15, values: { loss: 1 } },
			{ step: 20, values: { other: 9 } },
		],
	];
	expect(curvePoints(runs, "loss", 12)).toEqual([
		{ step: 15, run1: 1 },
		{ step: 20, run0: 2 },
	]);
	expect(valueNear(runs[1] ?? [], "loss", 20)).toBe(1);
});
