import { afterEach, beforeEach, expect, test } from "bun:test";
import {
	appendFileSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readMetricCurve, reduceSamples } from "./metric-history";

let root: string;
let file: string;
beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "anvil-curve-"));
	file = join(root, "metrics.jsonl");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const lines = (from: number, to: number, value = (step: number) => 1 / step) =>
	Array.from({ length: to - from + 1 }, (_, index) => {
		const step = from + index;
		return `${JSON.stringify({ step, loss: value(step) })}\n`;
	}).join("");

test("a long run keeps its start, its end, its spike and every validation", async () => {
	// More than Anvil holds in memory, so the start was reduced several times.
	const steps = 60_000;
	const validations = Array.from(
		{ length: 5 },
		(_, index) => `{"step":${(index + 1) * 12_000},"validation_loss":0.5}\n`,
	);
	writeFileSync(
		file,
		lines(1, steps, (step) => (step === 777 ? 99 : 1 / step)) +
			validations.join(""),
	);
	const curve = await readMetricCurve(file);
	expect(curve.length).toBeLessThanOrEqual(600);
	expect(curve[0]?.step).toBe(1);
	expect(curve.at(-1)?.step).toBe(steps);
	const widest = Math.max(
		...curve.slice(1).map(({ step }, at) => step - (curve[at]?.step ?? 0)),
	);
	expect(widest).toBeLessThan(steps / 100);
	expect(curve.find(({ step }) => step === 777)?.values.loss).toBe(99);
	expect(
		curve.filter(({ values }) => "validation_loss" in values),
	).toHaveLength(5);
});

test("new lines are added, and a half-written one waits until it is complete", async () => {
	writeFileSync(file, `${lines(1, 2)}{"step":3,"lo`);
	expect((await readMetricCurve(file)).map(({ step }) => step)).toEqual([1, 2]);
	appendFileSync(file, 'ss":0.3}\n{"step":2,"validation_loss":0.4}\n');
	expect(await readMetricCurve(file)).toEqual([
		{ step: 1, values: { loss: 1 } },
		{ step: 2, values: { loss: 0.5, validation_loss: 0.4 } },
		{ step: 3, values: { loss: 0.3 } },
	]);
});

test("a file that was written again, also with more lines, replaces the old curve", async () => {
	writeFileSync(file, lines(1, 5));
	await readMetricCurve(file);
	writeFileSync(
		file,
		lines(10, 30, () => 7),
	);
	const curve = await readMetricCurve(file);
	expect(curve[0]).toEqual({ step: 10, values: { loss: 7 } });
	expect(curve).toHaveLength(21);
});

test("a missing file and a symbolic link give no curve", async () => {
	expect(await readMetricCurve(file)).toEqual([]);
	writeFileSync(join(root, "secret"), lines(1, 3));
	symlinkSync(join(root, "secret"), file);
	expect(await readMetricCurve(file)).toEqual([]);
});

test("each metric keeps its lowest and highest value", () => {
	const samples = Array.from({ length: 5000 }, (_, step) => ({
		step,
		values: { a: step === 4321 ? -5 : 1, b: step === 1234 ? 50 : 2 },
	}));
	const reduced = reduceSamples(samples);
	expect(reduced.length).toBeLessThanOrEqual(600);
	expect(reduced.map(({ values }) => values.a)).toContain(-5);
	expect(reduced.map(({ values }) => values.b)).toContain(50);
});
