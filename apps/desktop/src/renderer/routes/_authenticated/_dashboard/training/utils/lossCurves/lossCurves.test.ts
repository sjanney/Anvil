import { describe, expect, test } from "bun:test";
import { fitSignal, lossCurves, validationAt } from "./lossCurves";

const run = (validation: number[], training: number[]) =>
	validation.map((value, index) => ({
		step: (index + 1) * 50,
		values: { loss: training[index] ?? 0, validation_loss: value, lr: 1 },
	}));

describe("fitSignal", () => {
	test("finds the best step when only the training loss keeps falling", () => {
		expect(
			fitSignal(run([1, 0.8, 0.7, 0.75, 0.8], [1, 0.8, 0.6, 0.5, 0.4])),
		).toEqual({ kind: "overfitting", bestStep: 150, bestValue: 0.7 });
	});

	test("accepts a small rise as noise", () => {
		expect(fitSignal(run([1, 0.8, 0.7, 0.702], [1, 0.8, 0.6, 0.5]))).toEqual({
			kind: "healthy",
		});
	});

	test("says nothing when both rise, or with too few checks", () => {
		expect(fitSignal(run([1, 0.7, 0.9, 1.2], [1, 0.6, 0.9, 1.1]))).toBeNull();
		expect(fitSignal(run([1, 0.7, 0.9], [1, 0.6, 0.5]))).toBeNull();
		expect(fitSignal([{ step: 1, values: { loss: 1 } }])).toBeNull();
	});
});

test("lossCurves draws both losses under one name and keeps other metrics", () => {
	const curves = lossCurves(run([0.9], [0.8]));
	expect(curves?.training).toEqual([
		{ step: 50, values: { loss: 0.8, lr: 1 } },
	]);
	expect(curves?.validation).toEqual([{ step: 50, values: { loss: 0.9 } }]);
	expect(lossCurves([{ step: 1, values: { loss: 1 } }])).toBeNull();
});

test("lossCurves keeps the token count of both, so a chart can use it", () => {
	const curves = lossCurves([
		{ step: 5, values: { loss: 2, val_loss: 3, trained_tokens: 900 } },
	]);
	const expected = [{ step: 5, values: { loss: 3, trained_tokens: 900 } }];
	expect(curves?.validation).toEqual(expected);
	expect(curves?.training[0]?.values).toEqual({ loss: 2, trained_tokens: 900 });
});

test("validationAt reads the step from the checkpoint name", () => {
	const samples = run([0.9, 0.7], [1, 1]);
	expect(validationAt(samples, "step-100")).toBe(0.7);
	expect(validationAt(samples, "final")).toBeNull();
});
