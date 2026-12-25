import { createReadStream } from "node:fs";
import { lstat, readdir, readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import {
	type CheckpointFormat,
	newestFirst,
	type RunCheckpoint,
	stepFromName,
} from "@anvil/core";
import { z } from "zod";
import { LOG_METRICS_FILE } from "./log-metrics";
import { readJson, readTrainerState } from "./state-files";
import { folderBytes } from "./storage";

const MAX_HISTORY_BYTES = 32 * 1024 * 1024;
const MAX_LISTED = 100;
const VALIDATION_LOSS =
	/^(eval|val|valid|validation|test|held_?out)(_|\/|\b).*loss$/i;
const PLAIN_VALIDATION_LOSS = ["validation_loss", "eval_loss", "val_loss"];

/** What the best checkpoint of an experiment run is judged by. */
export interface CheckpointGoal {
	metric: string;
	direction: "min" | "max";
}

export interface CheckpointMarks {
	kept?: readonly string[];
	goal?: CheckpointGoal;
}

export interface SavedCheckpoint {
	name: string;
	path: string;
	isFile: boolean;
	bytes: number;
	updatedAt: number;
	step: number | null;
	validationLoss: number | null;
	score: number | null;
	best: boolean;
	kept: boolean;
	/** 1 when a lower score is better. */
	sign: 1 | -1;
}

export const isPartial = (name: string) =>
	name.startsWith(".") || /\.(tmp|partial)$|(^|-)tmp-checkpoint-/.test(name);

const sidecarSchema = z.object({
	step: z.number().int().min(0).nullish().catch(null),
	validation_loss: z.number().nullish().catch(null),
});

/** The metrics of each wanted step, from the whole history of the run. */
async function historyAt(runDir: string, steps: Set<number>) {
	const byStep = new Map<number, Record<string, unknown>>();
	if (steps.size === 0) return byStep;
	for (const name of ["metrics.jsonl", LOG_METRICS_FILE]) {
		const file = join(runDir, name);
		const info = await lstat(file).catch(() => null);
		if (!info?.isFile() || info.size === 0) continue;
		const lines = createInterface({
			input: createReadStream(file, {
				start: Math.max(0, info.size - MAX_HISTORY_BYTES),
			}),
			crlfDelay: Number.POSITIVE_INFINITY,
		});
		for await (const line of lines) {
			try {
				const sample = JSON.parse(line) as Record<string, unknown>;
				const step = sample.step;
				if (typeof step === "number" && steps.has(step))
					byStep.set(step, { ...byStep.get(step), ...sample });
			} catch {
				// A half-written line.
			}
		}
		if (byStep.size > 0) break;
	}
	return byStep;
}

type Values = Record<string, unknown>[];

function numberIn(values: Values, key: string | null) {
	if (key === null) return null;
	for (const entry of values) {
		const value = entry[key];
		if (typeof value === "number" && Number.isFinite(value)) return value;
	}
	return null;
}

/** The one metric that ranks a run. Null when more than one could be it. */
function validationKey(keys: Set<string>) {
	const plain = PLAIN_VALIDATION_LOSS.find((key) => keys.has(key));
	if (plain) return plain;
	const [only, ...others] = [...keys].filter((key) =>
		VALIDATION_LOSS.test(key),
	);
	return only !== undefined && others.length === 0 ? only : null;
}

function goalKey(metric: string, keys: Set<string>) {
	const exact = [metric, `eval_${metric}`].find((key) => keys.has(key));
	if (exact) return exact;
	return PLAIN_VALIDATION_LOSS.includes(metric) ? validationKey(keys) : null;
}

/** Every checkpoint of a run, the newest first. */
export async function readCheckpoints(
	runDir: string,
	{ kept = [], goal }: CheckpointMarks = {},
): Promise<SavedCheckpoint[]> {
	const directory = join(runDir, "checkpoints");
	const info = await lstat(directory).catch(() => null);
	if (!info?.isDirectory()) return [];
	const names = await readdir(directory).catch((): string[] => []);
	const entries = (
		await Promise.all(
			names
				.filter((name) => !name.startsWith("."))
				.map(async (name) => {
					const path = join(directory, name);
					const found = await lstat(path).catch(() => null);
					if (!found || (!found.isFile() && !found.isDirectory())) return null;
					const [sidecar, state] = found.isDirectory()
						? await Promise.all([
								readJson(join(path, "anvil_checkpoint.json"), sidecarSchema),
								readTrainerState(join(path, "trainer_state.json")),
							])
						: [null, null];
					const recorded = sidecar?.step ?? state?.step ?? null;
					return {
						name,
						path,
						isFile: found.isFile(),
						bytes: found.size,
						updatedAt: found.mtimeMs,
						step: recorded ?? stepFromName(name),
						// An epoch is not a step of the metrics.
						isStep: recorded !== null || !/epoch/i.test(name),
						sidecar,
						// The log of a Trainer state also holds the evaluation at its step.
						logged: state?.logged ?? [],
					};
				}),
		)
	).filter((entry) => entry !== null);

	const shared = new Map<number, number>();
	for (const { step } of entries)
		if (step !== null) shared.set(step, (shared.get(step) ?? 0) + 1);
	// Two checkpoints of one step cannot both have the value in the history.
	const own = (entry: (typeof entries)[number]) =>
		entry.isStep && entry.step !== null && shared.get(entry.step) === 1
			? entry.step
			: null;
	const history = await historyAt(
		runDir,
		new Set(entries.map(own).filter((step) => step !== null)),
	);
	const measured = entries.map((entry) => {
		const step = own(entry);
		const loss = entry.sidecar?.validation_loss;
		const values: Values = [
			...(typeof loss === "number" ? [{ validation_loss: loss }] : []),
			...entry.logged,
			...(step === null ? [] : [history.get(step) ?? {}]),
		];
		return { entry, values };
	});
	// One measure for the whole run, so that the values compare.
	const keys = new Set(
		measured.flatMap(({ values }) =>
			values.flatMap((entry) =>
				Object.keys(entry).filter((key) => numberIn([entry], key) !== null),
			),
		),
	);
	const lossKey = validationKey(keys);
	// Without the metric of the goal, nothing says which checkpoint is best.
	const scoreKey = goal ? goalKey(goal.metric, keys) : lossKey;
	const sign: 1 | -1 = goal?.direction === "max" ? -1 : 1;
	const ordered = newestFirst(
		measured.map(({ entry, values }) => ({
			name: entry.name,
			path: entry.path,
			isFile: entry.isFile,
			bytes: entry.bytes,
			updatedAt: entry.updatedAt,
			step: entry.step,
			validationLoss: numberIn(values, lossKey),
			score: numberIn(values, scoreKey),
			best: false,
			kept: kept.includes(entry.name),
			sign,
		})),
	);
	const best = bestOf(ordered);
	if (best) best.best = true;
	return ordered;
}

function bestOf(checkpoints: SavedCheckpoint[]) {
	let best: SavedCheckpoint | undefined;
	for (const entry of checkpoints) {
		if (entry.score === null || isPartial(entry.name)) continue;
		if (!best || entry.sign * (entry.score - (best.score as number)) < 0)
			best = entry;
	}
	return best;
}

/** The newest ones, and always the best and those that a person kept. */
export function limitCheckpoints(checkpoints: SavedCheckpoint[]) {
	return checkpoints.filter(
		(entry, index) => index < MAX_LISTED || entry.best || entry.kept,
	);
}

export async function describeCheckpoint(
	checkpoint: SavedCheckpoint,
): Promise<RunCheckpoint> {
	const { name, path, isFile, updatedAt, step, validationLoss, best, kept } =
		checkpoint;
	return {
		name,
		updatedAt,
		...(isFile
			? {
					sizeBytes: checkpoint.bytes,
					format: name === "bigram.json" ? ("tiny-text" as const) : null,
					baseModel: null,
				}
			: await describeFolder(path)),
		...(step !== null && { step }),
		...(validationLoss !== null && { validationLoss }),
		...(best && { best }),
		...(kept && { kept }),
	};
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
	const sizeBytes = await folderBytes(directory);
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

/**
 * Removes old checkpoints of an ended run. It removes only one that has a step
 * and a score, and only when the best one is known.
 */
export async function pruneCheckpoints(
	runDir: string,
	{
		keepLast,
		marks,
		isNeeded,
		onlyList = false,
	}: {
		keepLast: number;
		/** Read before each removal, because a person can keep one at any time. */
		marks: () => CheckpointMarks;
		isNeeded: (name: string) => boolean;
		/** Says what it would remove, and removes nothing. */
		onlyList?: boolean;
	},
) {
	const removed: string[] = [];
	let bytes = 0;
	const checkpoints = await readCheckpoints(runDir, marks());
	if (!checkpoints.some(({ best }) => best))
		return { removed, bytes, unscored: checkpoints.length > keepLast };
	// A script can save more than one series, such as two stages. Each keeps its own.
	const series = new Map<string, SavedCheckpoint[]>();
	for (const entry of checkpoints) {
		const key = entry.name.replace(/\d+(\.\w+)?$/, "");
		series.set(key, [...(series.get(key) ?? []), entry]);
	}
	for (const group of series.values()) {
		const best = bestOf(group);
		const last = new Set(
			group.filter(({ name }) => !isPartial(name)).slice(0, keepLast),
		);
		for (const entry of group) {
			const { name, path, step, score } = entry;
			if (step === null || score === null || entry.best || entry === best)
				continue;
			if (last.has(entry) || isPartial(name)) continue;
			if (marks().kept?.includes(name) || isNeeded(name)) continue;
			if (!(await stat(path).catch(() => null))) continue;
			bytes += entry.isFile ? entry.bytes : await folderBytes(path);
			if (!onlyList) await rm(path, { recursive: true, force: true });
			removed.push(name);
		}
	}
	return { removed, bytes, unscored: false };
}
