import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { RunSpec } from "@anvil/core";
import { lock } from "proper-lockfile";
import { STOP_GRACE_MS } from "./local-process";

// A trainer can outlive a crashed host for its stop grace, so keep the lease longer.
const LEASE_STALE_MS = STOP_GRACE_MS + 15_000;

export interface GpuDevice {
	index: number;
	uuid: string;
	name: string;
}

export interface GpuLease {
	devices: GpuDevice[];
	compromised: AbortSignal;
	release(): Promise<void>;
}

export async function discoverGpus(): Promise<GpuDevice[]> {
	if (process.platform !== "linux") return [];
	try {
		const { stdout } = await promisify(execFile)(
			"nvidia-smi",
			["--query-gpu=index,uuid,name", "--format=csv,noheader"],
			{ timeout: 4000 },
		);
		const devices = stdout
			.trim()
			.split("\n")
			.flatMap((row) => {
				const [index, uuid, ...name] = row
					.split(",")
					.map((field) => field.trim());
				return index &&
					/^\d+$/.test(index) &&
					uuid &&
					/^GPU-[a-f0-9-]+$/i.test(uuid)
					? [{ index: Number(index), uuid, name: name.join(", ") }]
					: [];
			});
		const visible = process.env.CUDA_VISIBLE_DEVICES;
		if (visible === undefined) return devices;
		const ids = new Set(visible.split(",").map((value) => value.trim()));
		return devices.filter(
			(device) => ids.has(String(device.index)) || ids.has(device.uuid),
		);
	} catch (error) {
		const failure = error as NodeJS.ErrnoException & { stdout?: string };
		if (
			failure.code === "ENOENT" ||
			failure.stdout?.includes("No devices were found")
		)
			return [];
		throw error;
	}
}

export async function reserveGpus(
	spec: RunSpec,
	inventory: GpuDevice[],
	root = join(homedir(), ".anvil", "gpu-leases"),
): Promise<GpuLease | null> {
	const count = spec.gpuCount ?? spec.gpuIds.length;
	const candidates = spec.gpuIds.length
		? spec.gpuIds.flatMap((id) => inventory.filter((gpu) => gpu.index === id))
		: inventory;
	if (candidates.length < count) {
		throw new Error("The requested NVIDIA GPUs are unavailable on this host.");
	}

	await mkdir(root, { recursive: true, mode: 0o700 });
	const controller = new AbortController();
	const reservations = new Map<string, () => Promise<void>>();
	const release = async () => {
		const locks = [...reservations.values()];
		reservations.clear();
		await Promise.allSettled(locks.map((unlock) => unlock()));
	};
	try {
		for (const gpu of [...candidates].sort((a, b) =>
			a.uuid.localeCompare(b.uuid),
		)) {
			try {
				const unlock = await lock(join(root, gpu.uuid), {
					realpath: false,
					stale: LEASE_STALE_MS,
					onCompromised: (error) => controller.abort(error),
				});
				reservations.set(gpu.uuid, unlock);
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code !== "ELOCKED") throw error;
				if (spec.gpuIds.length) break;
			}
			if (reservations.size === count) {
				return {
					devices: candidates.filter((gpu) => reservations.has(gpu.uuid)),
					compromised: controller.signal,
					release,
				};
			}
		}
	} catch (error) {
		await release();
		throw error;
	}
	await release();
	return null;
}
