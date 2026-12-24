import { constants } from "node:fs";
import { lstat, open, readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import {
	type CheckpointFormat,
	type RunCheckpoint,
	type RunMetricSample,
	runMetricsSchema,
} from "@anvil/core";
import { z } from "zod";
import { LOG_METRICS_FILE } from "./log-metrics";

const MAX_METRICS_BYTES = 64 * 1024;

export async function readRunArtifacts(directory: string) {
	const [metrics, checkpoints] = await Promise.all([
		readRunMetrics(directory),
		readdir(join(directory, "checkpoints"), { withFileTypes: true }).catch(
			() => [],
		),
	]);
	return {
		metrics,
		checkpoints: checkpoints
			.filter(
				(entry) =>
					(entry.isFile() || entry.isDirectory()) &&
					!entry.name.startsWith("."),
			)
			.map((entry) => entry.name)
			.sort()
			.slice(0, 100),
	};
}

export async function readRunMetrics(directory: string) {
	return (
		(await readMetrics(join(directory, "metrics.json"))) ??
		lastValues(await readSamples(directory))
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

export async function readRunProgress(directory: string) {
	const [samples, checkpoints, dataReport] = await Promise.all([
		readSamples(directory),
		readCheckpointDetails(join(directory, "checkpoints")),
		readDataReport(join(directory, "data_report.json")),
	]);
	return { samples, checkpoints, dataReport };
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

async function readCheckpointDetails(
	directory: string,
): Promise<RunCheckpoint[]> {
	try {
		if (!(await lstat(directory)).isDirectory()) return [];
		const names = await readdir(directory);
		const results = await Promise.all(
			names
				.filter((name) => !name.startsWith("."))
				.sort()
				.slice(0, 100)
				.map(async (name) => {
					const path = join(directory, name);
					const info = await lstat(path).catch(() => null);
					if (!info || (!info.isFile() && !info.isDirectory())) return null;
					return {
						name,
						updatedAt: info.mtimeMs,
						...(info.isFile()
							? {
									sizeBytes: info.size,
									format:
										name === "bigram.json" ? ("tiny-text" as const) : null,
									baseModel: null,
								}
							: await describeFolder(path)),
					};
				}),
		);
		return results.filter((checkpoint) => checkpoint !== null);
	} catch {
		return [];
	}
}

const adapterConfig = z.object({
	base_model_name_or_path: z.string().nullish(),
	model: z.string().nullish(),
});

async function describeFolder(directory: string): Promise<{
	sizeBytes: number | null;
	format: CheckpointFormat | null;
	baseModel: string | null;
}> {
	const files = await readdir(directory).catch((): string[] => []);
	const sizes = await Promise.all(
		files.map((name) =>
			stat(join(directory, name)).then(
				({ size }) => size,
				() => 0,
			),
		),
	);
	const sizeBytes = sizes.reduce((sum, size) => sum + size, 0);
	const hasWeights = files.some((name) => name.endsWith(".safetensors"));
	if (hasWeights && files.includes("adapter_config.json")) {
		try {
			const config = adapterConfig.parse(
				JSON.parse(
					await readFile(join(directory, "adapter_config.json"), "utf8"),
				),
			);
			const baseModel = config.base_model_name_or_path ?? config.model;
			if (baseModel) return { sizeBytes, format: "adapter", baseModel };
		} catch {
			return { sizeBytes, format: null, baseModel: null };
		}
	}
	return {
		sizeBytes,
		format: hasWeights && files.includes("config.json") ? "model" : null,
		baseModel: null,
	};
}

const answerSchema = z.object({
	prompt: z.string(),
	expected: z.string(),
	answer: z.string(),
	correct: z.boolean(),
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
