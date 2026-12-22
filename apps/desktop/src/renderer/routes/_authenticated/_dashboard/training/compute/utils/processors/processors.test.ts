import { expect, test } from "bun:test";
import { processors, processorsOfRun } from "./processors";

const gpu = (id: number) => ({
	id,
	name: "NVIDIA RTX 4090",
	memoryMiB: 24564,
	usedMiB: 1024,
	utilization: 5,
});
const machine = {
	gpus: [gpu(0), gpu(1)],
	appleGpu: null,
	processor: { name: "Ryzen", cores: 32 },
	memoryBytes: 128e9,
};
const spec = { version: 1 as const, name: "Run", command: "python3", args: [] };

test("puts each run on the processors that it uses", () => {
	const all = processors(machine);
	expect(all.map(({ id }) => id)).toEqual(["gpu-0", "gpu-1", "cpu"]);
	const place = (gpuIds: number[], assigned?: number[], gpuCount?: number) =>
		processorsOfRun(
			{ spec: { ...spec, gpuIds, gpuCount }, assignedGpuIds: assigned },
			all,
		);
	expect(place([1])).toEqual(["gpu-1"]);
	expect(place([], [1], 1)).toEqual(["gpu-1"]);
	expect(place([], [], 1)).toEqual(["gpu-0", "gpu-1"]);
	expect(place([], [])).toEqual(["cpu"]);
	expect(place([7])).toEqual([]);
});

test("shows a Mac as one processor that shares the main memory", () => {
	const [apple, ...others] = processors({
		...machine,
		gpus: [],
		appleGpu: { name: "Apple M4 Pro", utilization: 28, usedMiB: 1 },
	});
	expect(others).toEqual([]);
	expect(apple).toMatchObject({
		kind: "apple",
		utilization: 28,
		usedBytes: 1024 ** 2,
		totalBytes: 128e9,
	});
});
