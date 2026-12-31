import { MINUTE_MS } from "@anvil/core";
import { type GpuReadings, readGpus } from "./gpu-readings";

const FRESH_MS = 4000;
const BUSY_MS = 5000;
const IDLE_MS = MINUTE_MS;
const KEEP_MS = 120 * MINUTE_MS;
const POINTS = 120;

export interface GpuSample {
	at: number;
	utilization: number | null;
	usedMiB: number | null;
}

export interface GpuHistory {
	from: number;
	to: number;
	/** The id is the number of the GPU, or "apple". */
	devices: { id: string; samples: GpuSample[] }[];
}

const mean = (values: (number | null)[]) => {
	const known = values.filter((value) => value !== null);
	return known.length
		? known.reduce((sum, value) => sum + value, 0) / known.length
		: null;
};

/**
 * Keeps what each GPU did in the last two hours. It reads often during a run and
 * slowly after it, and stops when no run and no person needed it for two hours.
 */
export class GpuMonitor {
	private readonly devices = new Map<string, GpuSample[]>();
	private last: { at: number; result: Promise<GpuReadings> } | undefined;
	private timer: NodeJS.Timeout | undefined;
	private neededAt = 0;
	private stopped = false;

	constructor(
		private readonly isTraining: () => boolean,
		private readonly read: () => Promise<GpuReadings> = readGpus,
		private readonly now: () => number = Date.now,
	) {}

	/** What the GPUs do now. Also starts the history. */
	readings(): Promise<GpuReadings> {
		this.neededAt = this.now();
		return this.sample();
	}

	history(minutes: number): GpuHistory {
		const to = this.now();
		const from = to - minutes * MINUTE_MS;
		const width = (minutes * MINUTE_MS) / POINTS;
		return {
			from,
			to,
			devices: [...this.devices].map(([id, samples]) => {
				const buckets = new Map<number, GpuSample[]>();
				for (const sample of samples) {
					if (sample.at < from) continue;
					const key = Math.floor(sample.at / width);
					buckets.set(key, [...(buckets.get(key) ?? []), sample]);
				}
				return {
					id,
					samples: [...buckets.values()].map((bucket) => ({
						at: bucket.at(-1)?.at ?? to,
						utilization: mean(bucket.map(({ utilization }) => utilization)),
						usedMiB: mean(bucket.map(({ usedMiB }) => usedMiB)),
					})),
				};
			}),
		};
	}

	stop() {
		this.stopped = true;
		clearTimeout(this.timer);
	}

	private async sample() {
		const at = this.now();
		if (!this.last || at - this.last.at >= FRESH_MS) {
			const result = this.read();
			this.last = { at, result };
			this.record(at, await result);
		}
		const readings = await this.last.result;
		this.schedule(readings);
		return readings;
	}

	private record(at: number, { gpus, apple }: GpuReadings) {
		const readings = [
			...gpus.map(({ id, utilization, usedMiB }) => ({
				id: String(id),
				utilization,
				usedMiB,
			})),
			...(apple ? [{ id: "apple", ...apple }] : []),
		];
		for (const { id, ...reading } of readings) {
			const kept = (this.devices.get(id) ?? []).filter(
				(sample) => sample.at >= at - KEEP_MS,
			);
			this.devices.set(id, [...kept, { at, ...reading }]);
		}
	}

	private schedule({ gpus, apple }: GpuReadings) {
		clearTimeout(this.timer);
		const training = this.isTraining();
		if (this.stopped || (gpus.length === 0 && !apple)) return;
		if (!training && this.now() - this.neededAt > KEEP_MS) return;
		this.timer = setTimeout(
			() => void this.sample(),
			training ? BUSY_MS : IDLE_MS,
		);
		this.timer.unref();
	}
}
