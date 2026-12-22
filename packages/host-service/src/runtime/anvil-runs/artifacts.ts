import { constants } from "node:fs";
import { lstat, open, readdir } from "node:fs/promises";
import { join } from "node:path";
import {
	type RunCheckpoint,
	type RunMetricSample,
	runMetricsSchema,
} from "@anvil/core";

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
			.filter((entry) => entry.isFile() || entry.isDirectory())
			.map((entry) => entry.name)
			.sort()
			.slice(0, 100),
	};
}

export function readRunMetrics(directory: string) {
	return readMetrics(join(directory, "metrics.json"));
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
	const [samples, checkpoints] = await Promise.all([
		readMetricHistory(join(directory, "metrics.jsonl")),
		readCheckpointDetails(join(directory, "checkpoints")),
	]);
	return { samples, checkpoints };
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
				.sort()
				.slice(0, 100)
				.map(async (name) => {
					const info = await lstat(join(directory, name)).catch(() => null);
					if (!info || (!info.isFile() && !info.isDirectory())) return null;
					return {
						name,
						updatedAt: info.mtimeMs,
						sizeBytes: info.isFile() ? info.size : null,
					};
				}),
		);
		return results.filter((checkpoint) => checkpoint !== null);
	} catch {
		return [];
	}
}
