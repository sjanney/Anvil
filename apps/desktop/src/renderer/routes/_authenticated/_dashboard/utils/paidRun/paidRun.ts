import { maxRunUsd, paidMachineMinutes, type RunSpec } from "@anvil/core";

export const paidRunMaxUsd = (usdPerHour: number, maxMinutes: number) =>
	maxRunUsd(usdPerHour, paidMachineMinutes(maxMinutes));

/** How many GPUs the host rents for a spec. */
export const rentedGpus = ({ gpuCount, gpuIds }: RunSpec) =>
	gpuCount ?? (gpuIds.length || 1);

/** The time limit that the host gives a paid run. */
export const paidTimeLimit = (spec: RunSpec, hostMinutes: number) =>
	Math.min(spec.limits?.maxMinutes ?? hostMinutes, hostMinutes);
