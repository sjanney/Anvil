import type { RunMachine } from "@anvil/core";

/** Product names and versions, the same in every language. */
export function describeMachine(machine: RunMachine | undefined) {
	if (!machine) return null;
	const { processor, memoryGiB, system, gpuDriver } = machine;
	return [
		processor,
		`${memoryGiB} GB`,
		system,
		gpuDriver && `NVIDIA ${gpuDriver}`,
	]
		.filter(Boolean)
		.join(", ");
}
