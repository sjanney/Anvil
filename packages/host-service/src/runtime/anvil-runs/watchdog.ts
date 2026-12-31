import { constants } from "node:fs";
import { open, stat } from "node:fs/promises";
import { join } from "node:path";
import { MINUTE_MS, type RunStopReason } from "@anvil/core";
import { LOG_METRICS_FILE } from "./log-metrics";

const TAIL_BYTES = 64 * 1024;
const NON_FINITE_SAMPLES = 3;
const EXPLODED_SAMPLES = 5;
// Python writes NaN and Infinity, which JSON.parse refuses.
const TRAIN_LOSS =
	/"(?:train(?:ing)?[_/])?loss"\s*:\s*(NaN|-?Infinity|-?\d[\d.eE+-]*)/;

export async function readTrainingLosses(runDir: string): Promise<number[]> {
	const losses = await readLosses(join(runDir, "metrics.jsonl"));
	return losses.length > 0
		? losses
		: readLosses(join(runDir, LOG_METRICS_FILE));
}

async function readLosses(path: string): Promise<number[]> {
	try {
		const file = await open(
			path,
			constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
		);
		try {
			const info = await file.stat();
			if (!info.isFile()) return [];
			const length = Math.min(info.size, TAIL_BYTES);
			const offset = info.size - length;
			const buffer = Buffer.alloc(length);
			const { bytesRead } = await file.read(buffer, 0, length, offset);
			const lines = buffer.toString("utf8", 0, bytesRead).split("\n");
			lines.pop();
			if (offset > 0) lines.shift();
			return lines.flatMap((line) => {
				const value = TRAIN_LOSS.exec(line)?.[1];
				return value === undefined ? [] : [Number(value)];
			});
		} finally {
			await file.close();
		}
	} catch {
		return [];
	}
}

export function findDivergence(
	losses: readonly number[],
	firstLoss: number | undefined,
): string | null {
	const recent = losses.slice(-NON_FINITE_SAMPLES);
	if (
		recent.length === NON_FINITE_SAMPLES &&
		!recent.some((loss) => Number.isFinite(loss))
	) {
		return `the loss was not a finite number for ${NON_FINITE_SAMPLES} samples in a row`;
	}
	const last = losses.slice(-EXPLODED_SAMPLES);
	if (
		firstLoss !== undefined &&
		last.length === EXPLODED_SAMPLES &&
		Math.min(...last) > firstLoss + Math.max(2 * Math.abs(firstLoss), 1)
	) {
		return `the loss stayed far above its first value (${firstLoss}) for ${EXPLODED_SAMPLES} samples`;
	}
	return null;
}

export interface RunHealth {
	activeMs: number;
	maxMs: number;
	budgetMs: number;
	idleMs: number;
	stallMs: number;
	divergence: string | null;
	freeDiskBytes: number | null;
	minFreeDiskBytes: number;
}

export function findStopReason(
	health: RunHealth,
): { reason: RunStopReason; message: string } | null {
	const minutes = (ms: number) => Math.round(ms / MINUTE_MS);
	if (health.divergence)
		return { reason: "diverged", message: health.divergence };
	// A new run needs the full minimum. An active run gets half, so it can still save.
	if (
		health.freeDiskBytes !== null &&
		health.freeDiskBytes < health.minFreeDiskBytes / 2
	)
		return { reason: "disk_low", message: "the disk is almost full" };
	if (health.activeMs >= health.budgetMs)
		return { reason: "budget", message: "the experiment has no time left" };
	if (health.activeMs >= health.maxMs)
		return {
			reason: "time_limit",
			message: `the run reached its limit of ${minutes(health.maxMs)} minutes`,
		};
	if (health.idleMs >= health.stallMs)
		return {
			reason: "stalled",
			message: `there was no output, metric or checkpoint for ${minutes(health.stallMs)} minutes`,
		};
	return null;
}

/** Changes whenever the script writes metrics or a checkpoint. */
export async function readRunActivity(runDir: string): Promise<string> {
	const marks = await Promise.all(
		["", "metrics.jsonl", "metrics.json", "checkpoints"].map((name) =>
			stat(join(runDir, name)).then(
				({ mtimeMs, size }) => `${mtimeMs}:${size}`,
				() => "",
			),
		),
	);
	return marks.join("|");
}
