import { constants } from "node:fs";
import { lstat, open, readFile } from "node:fs/promises";
import { join } from "node:path";
import { type RunMetricSample, runMetricsSchema } from "@anvil/core";
import { z } from "zod";
import {
	type CheckpointMarks,
	describeCheckpoint,
	limitCheckpoints,
	readCheckpoints,
} from "./checkpoints";
import { LOG_METRICS_FILE } from "./log-metrics";

const MAX_METRICS_BYTES = 64 * 1024;

export async function readRunArtifacts(
	directory: string,
	marks?: CheckpointMarks,
) {
	const [metrics, checkpoints] = await Promise.all([
		readRunMetrics(directory),
		readCheckpoints(directory, marks),
	]);
	return {
		metrics,
		checkpoints: limitCheckpoints(checkpoints).map(({ name }) => name),
	};
}

export async function readRunMetrics(
	directory: string,
	samples = readSamples(directory),
) {
	return (
		(await readMetrics(join(directory, "metrics.json"))) ??
		lastValues(await samples)
	);
}

/** What the script recorded, or else what Anvil read from its output. */
async function readSamples(directory: string) {
	const recorded = await readMetricHistory(join(directory, "metrics.jsonl"));
	return recorded.length > 0
		? recorded
		: readMetricHistory(join(directory, LOG_METRICS_FILE));
}

function lastValues(samples: RunMetricSample[]) {
	return samples.length > 0
		? (Object.assign(
				{},
				...samples.map(({ values }) => values),
			) as RunMetricSample["values"])
		: null;
}

async function readMetrics(file: string) {
	try {
		const handle = await open(
			file,
			constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
		);
		try {
			if (!(await handle.stat()).isFile()) return null;
			const buffer = Buffer.alloc(MAX_METRICS_BYTES + 1);
			const { bytesRead } = await handle.read(buffer);
			if (bytesRead > MAX_METRICS_BYTES) return null;
			const parsed = runMetricsSchema.safeParse(
				JSON.parse(buffer.toString("utf8", 0, bytesRead)),
			);
			return parsed.success ? parsed.data : null;
		} finally {
			await handle.close();
		}
	} catch {
		return null;
	}
}

const HISTORY_BYTES = 256 * 1024;
const MAX_SAMPLES = 600;

export async function readRunProgress(
	directory: string,
	marks?: CheckpointMarks,
) {
	const recorded = readSamples(directory);
	const [samples, metrics, checkpoints, dataReport] = await Promise.all([
		recorded,
		readRunMetrics(directory, recorded),
		readCheckpoints(directory, marks).then((all) =>
			Promise.all(limitCheckpoints(all).map(describeCheckpoint)),
		),
		readDataReport(join(directory, "data_report.json")),
	]);
	return { path: directory, samples, metrics, checkpoints, dataReport };
}

const revisionSchema = z.object({
	id: z.string(),
	revision: z.string().nullable(),
});
const dataReportSchema = z.object({
	used: z.number(),
	held_out: z.number(),
	skipped: z.record(z.string(), z.number()),
	model: revisionSchema.optional(),
	dataset: revisionSchema.optional(),
});

/** How many rows the built-in recipe used, held out and left out. */
async function readDataReport(file: string) {
	try {
		const info = await lstat(file);
		if (!info.isFile() || info.size > MAX_METRICS_BYTES) return null;
		return dataReportSchema.parse(JSON.parse(await readFile(file, "utf8")));
	} catch {
		return null;
	}
}

async function readMetricHistory(file: string): Promise<RunMetricSample[]> {
	try {
		const handle = await open(
			file,
			constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
		);
		try {
			const stat = await handle.stat();
			if (!stat.isFile()) return [];
			const length = Math.min(stat.size, HISTORY_BYTES);
			const offset = stat.size - length;
			const buffer = Buffer.alloc(length);
			const { bytesRead } = await handle.read(buffer, 0, length, offset);
			const lines = buffer.toString("utf8", 0, bytesRead).split("\n");
			// The trainer may still be writing the last line, and a tail can start mid-line.
			lines.pop();
			if (offset > 0) lines.shift();
			const byStep = new Map<number, RunMetricSample>();
			for (const line of lines) {
				const sample = parseMetricSample(line);
				if (!sample) continue;
				byStep.set(sample.step, {
					step: sample.step,
					values: { ...byStep.get(sample.step)?.values, ...sample.values },
				});
			}
			return [...byStep.values()]
				.sort((a, b) => a.step - b.step)
				.slice(-MAX_SAMPLES);
		} finally {
			await handle.close();
		}
	} catch {
		return [];
	}
}

function parseMetricSample(line: string): RunMetricSample | null {
	try {
		const parsed = runMetricsSchema.safeParse(JSON.parse(line));
		if (!parsed.success) return null;
		const { step, ...values } = parsed.data;
		if (step === undefined || !Number.isSafeInteger(step) || step < 0)
			return null;
		return { step, values };
	} catch {
		return null;
	}
}

const answerSchema = z.object({
	prompt: z.string(),
	expected: z.string(),
	answer: z.string(),
	correct: z.boolean(),
	/** The answer reached the length limit. Older evaluations do not say it. */
	cut: z.boolean().optional(),
});
const MAX_ANSWERS_BYTES = 8 * 1024 * 1024;

/** The answers that an evaluation wrote, one JSON object on each line. */
export async function readAnswers(directory: string) {
	const file = join(directory, "answers.jsonl");
	const info = await lstat(file).catch(() => null);
	if (!info?.isFile() || info.size > MAX_ANSWERS_BYTES) return [];
	return (await readFile(file, "utf8")).split("\n").flatMap((line) => {
		try {
			return [answerSchema.parse(JSON.parse(line))];
		} catch {
			return [];
		}
	});
}
