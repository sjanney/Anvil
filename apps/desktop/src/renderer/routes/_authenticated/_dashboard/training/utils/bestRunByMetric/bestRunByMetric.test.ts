import { describe, expect, test } from "bun:test";
import { bestRunByMetric, metricDirection } from "./bestRunByMetric";

describe("metricDirection", () => {
	test("knows losses go down and accuracy goes up", () => {
		expect(metricDirection("eval_loss")).toBe("lower");
		expect(metricDirection("val_perplexity")).toBe("lower");
		expect(metricDirection("eval_accuracy")).toBe("higher");
		expect(metricDirection("epoch")).toBeNull();
	});
});

describe("bestRunByMetric", () => {
	test("picks the lowest loss and the highest accuracy", () => {
		const loss = [
			{ runId: "a", value: 1.2 },
			{ runId: "b", value: 0.9 },
		];
		expect(bestRunByMetric("eval_loss", loss)).toBe("b");
		expect(bestRunByMetric("accuracy", loss)).toBe("a");
	});

	test("names no winner for a tie, one report, or an unknown metric", () => {
		expect(
			bestRunByMetric("loss", [
				{ runId: "a", value: 1 },
				{ runId: "b", value: 1 },
			]),
		).toBeNull();
		expect(
			bestRunByMetric("loss", [
				{ runId: "a", value: 1 },
				{ runId: "b", value: undefined },
			]),
		).toBeNull();
		expect(
			bestRunByMetric("epoch", [
				{ runId: "a", value: 1 },
				{ runId: "b", value: 3 },
			]),
		).toBeNull();
	});
});
