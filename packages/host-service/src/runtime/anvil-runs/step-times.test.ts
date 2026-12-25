import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseStepTimes, StepTimes, withTimes } from "./step-times";

const samples = (...steps: number[]) =>
	steps.map((step) => ({ step, values: { loss: 1 / step } }));

test("each step gets the time at which the run reached it", async () => {
	const root = mkdtempSync(join(tmpdir(), "anvil-times-"));
	try {
		const file = join(root, "times.jsonl");
		let written = samples();
		const times = new StepTimes(file, async () => written, 0);
		// The model loads for 30 seconds.
		await times.note(15_000);
		await times.note(30_000);
		written = samples(1, 11);
		await times.note(40_000);
		written = samples(1, 11, 21);
		await times.note(50_000);
		// A validation takes 60 seconds.
		await times.note(110_000);
		written = samples(1, 11, 21, 31);
		await times.note(120_000);
		const read = parseStepTimes(readFileSync(file, "utf8"));
		expect(
			withTimes(samples(1, 6, 11, 16, 21, 26, 31, 41), read).map(
				({ seconds }) => seconds,
			),
		).toEqual([30, 35, 40, 45, 50, 115, 120, undefined]);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("a script that starts again from the first step gets its new times", () => {
	const times = parseStepTimes(
		'{"step":1,"seconds":0}\n{"step":50,"seconds":10}\n{"step":2,"seconds":15}\n{"step":10,"seconds":20}\nbroken',
	);
	expect(times).toEqual([
		{ step: 1, seconds: 0 },
		{ step: 2, seconds: 15 },
		{ step: 10, seconds: 20 },
	]);
	expect(withTimes(samples(6), times)[0]?.seconds).toBe(17.5);
});
