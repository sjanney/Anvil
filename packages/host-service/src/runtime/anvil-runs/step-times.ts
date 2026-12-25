import { appendFile } from "node:fs/promises";
import { join } from "node:path";
import type { RunMetricSample } from "@anvil/core";
import { z } from "zod";

/** When each training step was seen, in seconds that the run was active. */
export const STEP_TIMES_FILE = "step-times.jsonl";

const stepTimeSchema = z.object({
	step: z.number().int().nonnegative(),
	seconds: z.number().nonnegative(),
});
export type StepTime = z.output<typeof stepTimeSchema>;

/** Notes at each check how far a run is. The time between two checks is shared out. */
export class StepTimes {
	private lastStep: number | undefined;
	private written: number | undefined;
	private checkedAt: number;
	private work: Promise<void> = Promise.resolve();

	constructor(
		private readonly file: string,
		private readonly readSamples: () => Promise<RunMetricSample[]>,
		activeMs: number,
	) {
		this.checkedAt = activeMs / 1000;
	}

	note(activeMs: number) {
		this.work = this.work
			.then(() => this.check(activeMs / 1000))
			// The chart can show steps without them.
			.catch(() => {});
		return this.work;
	}

	private async check(now: number) {
		const samples = await this.readSamples();
		const step = samples.at(-1)?.step;
		const before = this.checkedAt;
		this.checkedAt = now;
		if (step === undefined || step === this.lastStep) return;
		const times: StepTime[] = [];
		// A pause, such as a validation, belongs before the new steps.
		if (this.written !== before)
			times.push({
				step: this.lastStep ?? samples[0]?.step ?? step,
				seconds: before,
			});
		times.push({ step, seconds: now });
		this.lastStep = step;
		this.written = now;
		await appendFile(
			this.file,
			times.map((time) => `${JSON.stringify(time)}\n`).join(""),
		);
	}
}

export function parseStepTimes(text: string): StepTime[] {
	const times: StepTime[] = [];
	for (const line of text.split("\n")) {
		let time: StepTime;
		try {
			time = stepTimeSchema.parse(JSON.parse(line));
		} catch {
			continue;
		}
		// The script started its file again, so the old steps are gone.
		while ((times.at(-1)?.step ?? 0) > time.step) times.pop();
		times.push(time);
	}
	return times;
}

/** Adds the time to each sample that lies between two checks. */
export function withTimes(
	samples: RunMetricSample[],
	times: readonly StepTime[],
): RunMetricSample[] {
	if (times.length === 0) return samples;
	let next = 0;
	return samples.map((sample) => {
		while ((times[next]?.step ?? Number.POSITIVE_INFINITY) < sample.step)
			next++;
		const after = times[next];
		if (!after) return sample;
		const before = times[next - 1];
		if (after.step !== sample.step && !before) return sample;
		const share = before
			? (sample.step - before.step) / (after.step - before.step)
			: 1;
		const from = before ?? after;
		const seconds = from.seconds + share * (after.seconds - from.seconds);
		return { ...sample, seconds: Math.round(seconds * 100) / 100 };
	});
}

export const stepTimesFile = (directory: string) =>
	join(directory, STEP_TIMES_FILE);
