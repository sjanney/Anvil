import { expect, test } from "bun:test";
import { parseAppleGpu, parseNvidiaSmi } from "./gpu-readings";

test("reads NVIDIA cards, and leaves out what a card does not report", () => {
	// Values recorded from an RTX 2080 SUPER, and from an H200 split into MIG devices.
	const output = [
		"0, NVIDIA GeForce RTX 2080 SUPER, 8192, 602, 7, 40, 98.43, 250.00",
		"1, NVIDIA H200, 143771, 16959, [N/A], 36, 295.01, 700.00",
	].join("\n");
	expect(parseNvidiaSmi(output)).toEqual([
		{
			id: 0,
			name: "NVIDIA GeForce RTX 2080 SUPER",
			memoryMiB: 8192,
			usedMiB: 602,
			utilization: 7,
			temperatureC: 40,
			powerW: 98.43,
			powerLimitW: 250,
		},
		{
			id: 1,
			name: "NVIDIA H200",
			memoryMiB: 143771,
			usedMiB: 16959,
			utilization: null,
			temperatureC: 36,
			powerW: 295.01,
			powerLimitW: 700,
		},
	]);
	expect(parseNvidiaSmi("No devices were found")).toEqual([]);
});

test("reads the GPU of an Apple chip", () => {
	// Recorded from an M4 Pro.
	const output = `"PerformanceStatistics" = {"In use system memory (driver)"=0,"Alloc system memory"=2053308416,"Tiler Utilization %"=10,"Renderer Utilization %"=28,"Device Utilization %"=28,"In use system memory"=726663168}`;
	expect(parseAppleGpu(output)).toEqual({ utilization: 28, usedMiB: 693 });
	expect(parseAppleGpu("")).toBeNull();
});
