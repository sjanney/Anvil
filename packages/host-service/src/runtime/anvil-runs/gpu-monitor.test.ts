import { expect, test } from "bun:test";
import { GpuMonitor } from "./gpu-monitor";
import type { GpuReadings } from "./gpu-readings";

const MINUTE = 60_000;

const reading = (utilization: number | null): GpuReadings => ({
	gpus: [{ id: 0, name: "GPU", memoryMiB: 8192, usedMiB: 1024, utilization }],
	apple: null,
});

function setup(read: () => GpuReadings) {
	const clock = { now: 1_000 * MINUTE, reads: 0 };
	const monitor = new GpuMonitor(
		() => false,
		async () => {
			clock.reads += 1;
			return read();
		},
		() => clock.now,
	);
	return { clock, monitor };
}

test("shares one reading between callers that ask at the same time", async () => {
	const { clock, monitor } = setup(() => reading(50));
	await Promise.all([monitor.readings(), monitor.readings()]);
	expect(clock.reads).toBe(1);
	expect(monitor.history(10).devices[0]?.samples).toHaveLength(1);
	monitor.stop();
});

test("averages a long history, and forgets what is older than two hours", async () => {
	const usage = [10, 20, 60];
	const { clock, monitor } = setup(() => reading(usage.shift() ?? null));
	await monitor.readings();
	clock.now += 119 * MINUTE;
	await monitor.readings();
	clock.now += 5000;
	await monitor.readings();

	const long = monitor.history(120).devices[0]?.samples;
	expect(long?.map(({ utilization }) => utilization)).toEqual([10, 40]);
	const recent = monitor.history(10).devices[0]?.samples;
	expect(recent?.map(({ utilization }) => utilization)).toEqual([20, 60]);

	clock.now += 2 * MINUTE;
	await monitor.readings();
	expect(
		monitor
			.history(1000)
			.devices[0]?.samples.map(({ utilization }) => utilization),
	).not.toContain(10);
	monitor.stop();
});
