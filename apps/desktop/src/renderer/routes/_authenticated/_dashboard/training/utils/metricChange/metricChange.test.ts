import { expect, test } from "bun:test";
import { metricChange } from "./metricChange";

test("a change is better only in the good direction of its metric", () => {
	expect(metricChange("eval_loss", 0.6, 0.7).isBetter).toBe(true);
	expect(metricChange("eval_loss", 0.7, 0.6).isBetter).toBe(false);
	expect(metricChange("eval_accuracy", 0.9, 0.8).isBetter).toBe(true);
	expect(metricChange("eval_loss", 0.7, 0.7).isBetter).toBe(false);
	expect(metricChange("made_up_number", 2, 1).isBetter).toBe(false);
});
