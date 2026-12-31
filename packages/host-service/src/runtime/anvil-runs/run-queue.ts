import { GIB, minFreeDiskGiB, wantsGpu } from "@anvil/core";
import type { GpuDevice, GpuLease, reserveGpus } from "./gpu";
import type { RunContext } from "./run-context";
import type { StoredRun } from "./run-store";
import type { RunSupervisor } from "./run-supervisor";

const DISK_RETRY_MS = 5000;
const GPU_RETRY_MS = 2000;
/** How long `nvidia-smi` can fail before the waiting runs fail too. */
const GPU_READ_LIMIT_MS = 2 * 60_000;
/** How long later runs can take free GPUs before the oldest waiting run. */
const GPU_OVERTAKE_MS = 10 * 60_000;

export interface WaitingRun {
	id: string;
	reason: "disk" | "gpu" | "run";
	/** The free space that this run needs, when it waits for the disk. */
	neededBytes: number | null;
}

export interface QueueTiming {
	gpuRetryMs?: number;
	gpuReadLimitMs?: number;
	gpuOvertakeMs?: number;
}

/**
 * Decides which run starts next. One CPU run at a time on this machine. GPU runs
 * start side by side on the GPUs they reserve. Another machine takes one run at a time.
 */
export class RunQueue {
	private isOpen = false;
	private diskRetry: NodeJS.Timeout | undefined;
	private gpuRetry: NodeJS.Timeout | undefined;
	private reservingGpus = false;
	private gpusUnreadSince: number | undefined;
	private gpuWait: { id: string; since: number } | undefined;

	constructor(
		private readonly context: RunContext,
		private readonly supervisor: RunSupervisor,
		private readonly reserve: typeof reserveGpus,
		private readonly timing: QueueTiming,
	) {}

	/** Nothing starts before this. */
	open() {
		this.isOpen = true;
		this.advance();
	}

	stop() {
		this.isOpen = false;
		clearTimeout(this.diskRetry);
		clearTimeout(this.gpuRetry);
	}

	state() {
		return {
			blocked: this.diskRetry ? ("disk_low" as const) : null,
			waiting: this.waiting(),
			...this.context.store.counts(),
		};
	}

	/** Why each queued run has not started yet. */
	private waiting(): WaitingRun[] {
		const queued = this.context.store.queued();
		if (queued.length === 0) return [];
		const { fits, neededBytes } = this.disk();
		return queued.map((run) => {
			if (!fits(run))
				return { id: run.id, reason: "disk", neededBytes: neededBytes(run) };
			const reason = wantsGpu(run.spec) && !run.place ? "gpu" : "run";
			return { id: run.id, reason, neededBytes: null };
		});
	}

	/** The room on the disk of this machine now. */
	private disk() {
		const free = this.context.freeDiskBytes();
		const limits = this.context.settings.limits();
		const neededBytes = ({ spec }: StoredRun) =>
			minFreeDiskGiB(spec, limits) * GIB;
		return {
			neededBytes,
			fits: (run: StoredRun) => free === null || free >= neededBytes(run),
		};
	}

	advance() {
		this.advanceRemoteRuns();
		while (!this.supervisor.hasLocalCpu()) {
			const next = this.nextLocal(false);
			if (!next) break;
			this.supervisor.start(next);
		}
		void this.advanceGpuRuns();
	}

	private advanceRemoteRuns() {
		const busy = this.supervisor.busyMachines();
		for (const next of this.startable()) {
			const { place } = next;
			if (!place || (place.kind === "ssh" && busy.has(place.machineId)))
				continue;
			if (this.supervisor.start(next) && place.kind === "ssh")
				busy.add(place.machineId);
		}
	}

	private nextLocal(gpu: boolean, passed?: Set<string>) {
		return this.startable().find(
			({ id, spec, place }) =>
				!place && wantsGpu(spec) === gpu && !passed?.has(id),
		);
	}

	/** The queued runs that the disk of this machine has room for. */
	private startable() {
		if (!this.isOpen) return [];
		const queued = this.context.store.queued();
		clearTimeout(this.diskRetry);
		this.diskRetry = undefined;
		if (queued.length === 0) return [];
		const fitting = queued.filter(this.disk().fits);
		if (fitting.length < queued.length) {
			this.diskRetry = setTimeout(() => this.advance(), DISK_RETRY_MS);
			this.diskRetry.unref();
		}
		return fitting;
	}

	private async advanceGpuRuns() {
		if (this.reservingGpus) return;
		this.reservingGpus = true;
		clearTimeout(this.gpuRetry);
		const passed = new Set<string>();
		try {
			for (
				let next = this.nextLocal(true, passed);
				next;
				next = this.nextLocal(true, passed)
			) {
				const isWaiting = () =>
					this.isOpen && this.context.store.find(next.id)?.status === "queued";
				let gpus: GpuDevice[];
				try {
					gpus = await this.context.discoverGpus();
					this.gpusUnreadSince = undefined;
				} catch (error) {
					if (!this.isOpen) return;
					// One slow `nvidia-smi` must not end a night of queued runs.
					this.gpusUnreadSince ??= Date.now();
					const limit = this.timing.gpuReadLimitMs ?? GPU_READ_LIMIT_MS;
					if (Date.now() - this.gpusUnreadSince < limit)
						return this.retryGpus();
					if (isWaiting()) this.supervisor.fail(next.id, error);
					continue;
				}
				let lease: GpuLease | null;
				try {
					lease = await this.reserve(next.spec, gpus);
				} catch (error) {
					if (!this.isOpen) return;
					if (isWaiting()) this.supervisor.fail(next.id, error);
					continue;
				}
				if (!isWaiting()) {
					await lease?.release();
					continue;
				}
				if (!lease) {
					const isOldest = passed.size === 0;
					passed.add(next.id);
					if (isOldest && !this.letsOthersPass(next.id)) break;
					continue;
				}
				if (this.gpuWait?.id === next.id) this.gpuWait = undefined;
				if (!this.supervisor.start(next, lease)) await lease.release();
			}
			this.gpusUnreadSince = undefined;
			if (passed.size > 0) this.retryGpus();
		} catch (error) {
			if (this.isOpen)
				console.error("[anvil-runs] could not schedule GPU runs:", error);
		} finally {
			this.reservingGpus = false;
		}
	}

	private retryGpus() {
		this.gpuRetry = setTimeout(
			() => this.advance(),
			this.timing.gpuRetryMs ?? GPU_RETRY_MS,
		);
		this.gpuRetry.unref();
	}

	/** Small runs that keep taking the free GPUs must not hold back a large one for good. */
	private letsOthersPass(id: string) {
		if (this.gpuWait?.id !== id) this.gpuWait = { id, since: Date.now() };
		const limit = this.timing.gpuOvertakeMs ?? GPU_OVERTAKE_MS;
		return Date.now() - this.gpuWait.since < limit;
	}
}
