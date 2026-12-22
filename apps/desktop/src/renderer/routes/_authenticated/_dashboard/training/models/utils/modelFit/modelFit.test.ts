import { expect, test } from "bun:test";
import { modelFit } from "./modelFit";

const memory = {
	kind: "gpu" as const,
	name: "GPU",
	totalBytes: 24e9,
	usableBytes: 16e9,
};

test("tells a model that trains from one that only loads", () => {
	expect(modelFit(1.5e9, memory)).toMatchObject({
		weights: "fits",
		roomBytes: 14.5e9,
		fullTraining: "fits",
	});
	expect(modelFit(8e9, memory)).toMatchObject({
		weights: "fits",
		fullTrainingBytes: 64e9,
		fullTraining: "too-large",
	});
	expect(modelFit(20e9, memory)).toMatchObject({
		weights: "tight",
		roomBytes: 0,
	});
	expect(modelFit(30e9, memory).weights).toBe("too-large");
});
