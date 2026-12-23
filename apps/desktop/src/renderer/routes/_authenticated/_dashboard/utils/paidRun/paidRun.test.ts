import { describe, expect, test } from "bun:test";
import { runSpecSchema } from "@anvil/core";
import { paidRunMaxUsd, paidTimeLimit, rentedGpus } from "./paidRun";

const spec = (fields: Record<string, unknown>) =>
	runSpecSchema.parse({
		version: 1,
		name: "run",
		command: "python3",
		args: [],
		gpuIds: [],
		...fields,
	});

describe("paid run", () => {
	test("counts the setup time in the most that it can cost", () => {
		expect(paidRunMaxUsd(3, 40)).toBe(3);
	});

	test("rents one GPU for each that the spec asks for", () => {
		expect(rentedGpus(spec({}))).toBe(1);
		expect(rentedGpus(spec({ gpuIds: [0, 1] }))).toBe(2);
		expect(rentedGpus(spec({ gpuCount: 4 }))).toBe(4);
	});

	test("keeps the time limit inside the limit of the host", () => {
		expect(paidTimeLimit(spec({}), 90)).toBe(90);
		expect(paidTimeLimit(spec({ limits: { maxMinutes: 600 } }), 90)).toBe(90);
		expect(paidTimeLimit(spec({ limits: { maxMinutes: 30 } }), 90)).toBe(30);
	});
});
