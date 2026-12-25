import { afterEach, expect, jest, test } from "bun:test";
import { startTestHost } from "renderer/lib/anvil-demo/fixtures/testHost";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useTrainingCompute } = await import("./useTrainingCompute");

let host: ReturnType<typeof startTestHost>;

afterEach(() => {
	jest.useRealTimers();
	cleanup();
	host.restore();
});

test("the hardware updates again after a failed request", async () => {
	jest.useFakeTimers();
	let isDown = false;
	let load = 0;
	host = startTestHost({
		"anvilRuns.compute": () => {
			if (isDown) throw new Error("Failed to fetch");
			return { load: ++load };
		},
	});
	const { result } = renderHook(() => useTrainingCompute({ live: true }), host);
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
	expect(result.current.isError).toBe(true);
	const before = load;
	isDown = false;
	await pass(10);
	expect(result.current.isError).toBe(false);
	expect(load).toBeGreaterThan(before);
});
