import { constants } from "node:fs";
import { type FileHandle, open } from "node:fs/promises";
import type { RunMetricSample } from "@anvil/core";

/** Enough for a chart. An open page asks for them every few seconds. */
const MAX_SAMPLES = 600;
/** Every metric keeps its shape, also when a run writes many. */
const MIN_SAMPLES_PER_METRIC = 20;
/** Above this, old points are reduced in memory too. */
const MAX_HELD = 20_000;
const CHUNK_BYTES = 1024 * 1024;
/** Enough bytes to notice that a script wrote the file again from the start. */
const MARK_BYTES = 256;
const MAX_FILES = 16;
const MAX_NAME = 100;

/** Keeps the numbers of a record, and leaves out text and other values. */
export function readNumbers(value: unknown): Record<string, number> | null {
	if (typeof value !== "object" || value === null || Array.isArray(value))
		return null;
	return Object.fromEntries(
		Object.entries(value).filter(
			([name, entry]) =>
				name.length <= MAX_NAME &&
				typeof entry === "number" &&
				Number.isFinite(entry),
		),
	);
}

export function parseMetricSample(line: string): RunMetricSample | null {
	try {
		const numbers = readNumbers(JSON.parse(line));
		if (!numbers) return null;
		const { step, ...values } = numbers;
		if (step === undefined || !Number.isSafeInteger(step) || step < 0)
			return null;
		return Object.keys(values).length > 0 ? { step, values } : null;
	} catch {
		return null;
	}
}

/**
 * Fewer points with the same shape: the first, the last, and the lowest and the
 * highest value of each stretch, for each metric. A spike stays visible.
 */
export function reduceSamples(
	samples: readonly RunMetricSample[],
	most = MAX_SAMPLES,
): RunMetricSample[] {
	if (samples.length <= most) return [...samples];
	const byMetric = new Map<string, number[]>();
	for (const [index, { values }] of samples.entries())
		for (const name of Object.keys(values)) {
			const indexes = byMetric.get(name);
			if (indexes) indexes.push(index);
			else byMetric.set(name, [index]);
		}
	const kept = new Set<number>();
	let left = most;
	// The rarest metric first, so that it leaves its unused share to the others.
	const rarest = [...byMetric].sort(([, a], [, b]) => a.length - b.length);
	for (const [at, [name, indexes]] of rarest.entries()) {
		const share = Math.max(
			MIN_SAMPLES_PER_METRIC,
			Math.floor(left / (rarest.length - at)),
		);
		const chosen =
			indexes.length <= share
				? indexes
				: extremes(samples, name, indexes, Math.floor(share / 2) - 1);
		for (const index of chosen) kept.add(index);
		left -= chosen.length;
	}
	return [...kept]
		.sort((a, b) => a - b)
		.map((index) => samples[index] as RunMetricSample);
}

/** Stretches have the same number of steps, because old parts can have fewer points. */
function extremes(
	samples: readonly RunMetricSample[],
	name: string,
	indexes: number[],
	stretches: number,
) {
	const stepOf = (index: number) => samples[index]?.step as number;
	const readValue = (index: number) => samples[index]?.values[name] as number;
	const first = indexes[0] as number;
	const last = indexes.at(-1) as number;
	const width = (stepOf(last) - stepOf(first) + 1) / stretches;
	const lowest = new Map<number, number>();
	const highest = new Map<number, number>();
	for (const index of indexes) {
		const stretch = Math.floor((stepOf(index) - stepOf(first)) / width);
		const low = lowest.get(stretch);
		const high = highest.get(stretch);
		if (low === undefined || readValue(index) < readValue(low))
			lowest.set(stretch, index);
		if (high === undefined || readValue(index) > readValue(high))
			highest.set(stretch, index);
	}
	return [first, last, ...lowest.values(), ...highest.values()];
}

/** Reads what a file gained since the last time, so a long run stays cheap. */
class MetricFile {
	private inode = 0;
	private offset = 0;
	private mark = Buffer.alloc(0);
	private rest = Buffer.alloc(0);
	private steps = new Map<number, RunMetricSample>();
	private samples: RunMetricSample[] = [];
	private reading: Promise<unknown> = Promise.resolve();

	constructor(private readonly path: string) {}

	read(): Promise<RunMetricSample[]> {
		const next = this.reading.then(() => this.update());
		this.reading = next.catch(() => {});
		return next;
	}

	private async update() {
		const file = await open(
			this.path,
			constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
		);
		try {
			const stat = await file.stat();
			if (!stat.isFile()) return [];
			if (!(await this.continues(file, stat.ino, stat.size))) this.reset();
			this.inode = stat.ino;
			const before = this.offset;
			while (this.offset < stat.size) {
				const buffer = Buffer.alloc(
					Math.min(CHUNK_BYTES, stat.size - this.offset),
				);
				const { bytesRead } = await file.read(
					buffer,
					0,
					buffer.length,
					this.offset,
				);
				if (bytesRead === 0) break;
				this.take(buffer.subarray(0, bytesRead));
			}
			if (this.offset !== before) this.samples = reduceSamples(this.sorted());
			return this.samples;
		} finally {
			await file.close();
		}
	}

	private async continues(file: FileHandle, inode: number, size: number) {
		if (inode !== this.inode || size < this.offset) return false;
		const { length } = this.mark;
		const found = Buffer.alloc(length);
		await file.read(found, 0, length, this.offset - length);
		return found.equals(this.mark);
	}

	private reset() {
		this.offset = 0;
		this.mark = Buffer.alloc(0);
		this.rest = Buffer.alloc(0);
		this.steps.clear();
		this.samples = [];
	}

	private take(chunk: Buffer) {
		this.offset += chunk.length;
		this.mark = Buffer.concat([this.mark, chunk]).subarray(-MARK_BYTES);
		const data = Buffer.concat([this.rest, chunk]);
		// The trainer may still be writing the last line.
		const end = data.lastIndexOf("\n") + 1;
		this.rest = Buffer.from(data.subarray(end));
		if (this.rest.length > CHUNK_BYTES) this.rest = Buffer.alloc(0);
		for (const line of data.toString("utf8", 0, end).split("\n")) {
			const sample = parseMetricSample(line);
			if (!sample) continue;
			this.steps.set(sample.step, {
				step: sample.step,
				values: { ...this.steps.get(sample.step)?.values, ...sample.values },
			});
		}
		if (this.steps.size > MAX_HELD)
			this.steps = new Map(
				reduceSamples(this.sorted(), MAX_HELD / 2).map((sample) => [
					sample.step,
					sample,
				]),
			);
	}

	private sorted() {
		return [...this.steps.values()].sort((a, b) => a.step - b.step);
	}
}

const files = new Map<string, MetricFile>();

/** The whole curve of a run, in at most a few hundred points. */
export async function readMetricCurve(path: string) {
	const file = files.get(path) ?? new MetricFile(path);
	// The one used last goes to the end, so the oldest is removed first.
	files.delete(path);
	files.set(path, file);
	for (const oldest of files.keys()) {
		if (files.size <= MAX_FILES) break;
		files.delete(oldest);
	}
	return file.read().catch(() => {
		files.delete(path);
		return [];
	});
}
