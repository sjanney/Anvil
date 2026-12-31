import {
	isActiveRun,
	type Machine,
	type ProviderStatus,
	type TrainingCompute,
} from "@anvil/core";
import { type PlaceTarget, placeKey } from "../../../../utils/runPlace";
import { shortGpuName } from "../../../../utils/shortGpuName";
import type { TrainingRunRow } from "../../../types";

const MIB = 1024 ** 2;

/** Something that a run can train on: a part of this machine, a machine or a provider. */
export interface Processor {
	/** Also the name of its page in the URL. */
	id: string;
	/** The name of its readings in the GPU history. Null when nothing measures it. */
	historyId: string | null;
	kind: "gpu" | "apple" | "cpu" | "machine" | "provider";
	place: PlaceTarget;
	index: number | null;
	name: string | null;
	/** From 0 to 100. */
	utilization: number | null;
	usedBytes: number | null;
	totalBytes: number | null;
	temperatureC: number | null;
	powerW: number | null;
	powerLimitW: number | null;
}

const LOCAL: PlaceTarget = { kind: "local" };

const UNMEASURED = {
	place: LOCAL,
	index: null,
	utilization: null,
	usedBytes: null,
	temperatureC: null,
	powerW: null,
	powerLimitW: null,
};

const toBytes = (mib: number | null | undefined) =>
	mib === null || mib === undefined ? null : mib * MIB;

/** The NVIDIA GPUs and the CPU, or the one chip of a machine without such a GPU. */
export function processors(
	compute: Pick<
		TrainingCompute,
		"gpus" | "appleGpu" | "processor" | "memoryBytes"
	>,
): Processor[] {
	const { gpus, appleGpu, processor, memoryBytes } = compute;
	if (gpus.length === 0 && appleGpu)
		return [
			{
				...UNMEASURED,
				id: "apple",
				historyId: "apple",
				kind: "apple",
				name: appleGpu.name,
				utilization: appleGpu.utilization ?? null,
				usedBytes: toBytes(appleGpu.usedMiB),
				totalBytes: memoryBytes,
			},
		];
	return [
		...gpus.map((gpu) => ({
			id: `gpu-${gpu.id}`,
			place: LOCAL,
			historyId: String(gpu.id),
			kind: "gpu" as const,
			index: gpu.id,
			name: gpu.name,
			utilization: gpu.utilization,
			usedBytes: toBytes(gpu.usedMiB),
			totalBytes: toBytes(gpu.memoryMiB),
			temperatureC: gpu.temperatureC ?? null,
			powerW: gpu.powerW ?? null,
			powerLimitW: gpu.powerLimitW ?? null,
		})),
		{
			...UNMEASURED,
			id: "cpu",
			historyId: null,
			kind: "cpu",
			name: processor?.name ?? null,
			totalBytes: memoryBytes,
		},
	];
}

/**
 * The other machines, and the providers that are connected or have runs.
 * Nothing measures them over time, so they have no history.
 */
export function remoteProcessors(
	machines: readonly Machine[],
	providers: readonly ProviderStatus[],
	runs: readonly Pick<TrainingRunRow, "place">[],
): Processor[] {
	const used = new Set(runs.map(({ place }) => placeKey(place)));
	const remote = (place: PlaceTarget, kind: "machine" | "provider") => ({
		...UNMEASURED,
		id: placeKey(place),
		historyId: null,
		kind,
		place,
		totalBytes: null,
	});
	return [
		...machines.map(({ id, name }) => ({
			...remote({ kind: "ssh", machineId: id }, "machine"),
			name,
		})),
		...providers
			.filter(
				({ provider, supported, connected }) =>
					used.has(placeKey({ kind: "provider", provider })) ||
					(supported && connected),
			)
			.map(({ provider }) => ({
				...remote({ kind: "provider", provider }, "provider"),
				name: null,
			})),
	];
}

/** The short name of the GPU that a machine had at its last check. */
export function machineGpuName({ lastCheck }: Pick<Machine, "lastCheck">) {
	const gpus = lastCheck?.gpus ?? [];
	const first = gpus[0];
	if (!first) return null;
	const name = shortGpuName(first.name);
	return gpus.length > 1 ? `${gpus.length} × ${name}` : name;
}

/** The processors that a run uses, or can get while it waits. */
export function processorsOfRun(
	{
		spec,
		assignedGpuIds,
		place,
	}: Pick<TrainingRunRow, "spec" | "assignedGpuIds" | "place">,
	every: readonly Processor[],
): string[] {
	const key = placeKey(place);
	const all = every.filter((processor) => placeKey(processor.place) === key);
	if (key !== "local") return all.map(({ id }) => id);
	const ids = assignedGpuIds?.length ? assignedGpuIds : spec.gpuIds;
	const gpus = all.filter(({ kind }) => kind === "gpu");
	if (ids.length > 0)
		return gpus
			.filter(({ index }) => index !== null && ids.includes(index))
			.map(({ id }) => id);
	if (spec.gpuCount) return gpus.map(({ id }) => id);
	const other = all.find(({ kind }) => kind !== "gpu");
	return other ? [other.id] : [];
}

export const isBusy = ({ status }: Pick<TrainingRunRow, "status">) =>
	isActiveRun(status);
