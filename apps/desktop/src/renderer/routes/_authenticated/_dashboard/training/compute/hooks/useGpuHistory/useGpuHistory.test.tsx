import { afterEach, expect, jest, test } from "bun:test";
import { startTestHost } from "renderer/lib/anvil-demo/fixtures/testHost";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useGpuHistory } = await import("./useGpuHistory");

let host: ReturnType<typeof startTestHost>;

afterEach(() => {
	jest.useRealTimers();
	cleanup();
	host.restore();
});

test("a failed refresh keeps the chart, and the next one updates it", async () => {
	jest.useFakeTimers();
	let isDown = false;
	let to = 0;
	host = startTestHost({
		"anvilRuns.gpuHistory": () => {
			if (isDown) throw new Error("Failed to fetch");
			return { from: 0, to: ++to, devices: [] };
		},
	});
	const { result } = renderHook(() => useGpuHistory(10), host);
	const pass = (seconds: number) =>
		act(async () => {
			for (let second = 0; second < seconds; second++) {
				jest.advanceTimersByTime(1000);
				for (let turn = 0; turn < 20; turn++) await Promise.resolve();
			}
		});
	await pass(1);
	isDown = true;
	await pass(10);
	const before = result.current.data?.to;
	expect(before).toBeGreaterThan(0);
	expect(result.current.error).toBeNull();
	isDown = false;
	await pass(10);
	expect(result.current.data?.to).toBeGreaterThan(before ?? 0);
});
