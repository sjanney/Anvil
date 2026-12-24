import { afterEach, expect, jest, test } from "bun:test";
import { startTestHost } from "renderer/lib/anvil-demo/fixtures/testHost";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useAnvilPlaces } = await import("./useAnvilPlaces");

let host: ReturnType<typeof startTestHost>;

afterEach(() => {
	jest.useRealTimers();
	cleanup();
	host.restore();
});

test("a failed refresh keeps the machines, and the next one updates them", async () => {
	jest.useFakeTimers();
	let isDown = false;
	let spentUsd = 0;
	host = startTestHost({
		"anvilPlaces.machines": () => {
			if (isDown) throw new Error("Failed to fetch");
			return [{ id: "machine" }];
		},
		"anvilPlaces.providers": () => [],
		"anvilPlaces.costs": () => {
			if (isDown) throw new Error("Failed to fetch");
			return { spentUsd: ++spentUsd, charges: [] };
		},
	});
	const { result } = renderHook(() => useAnvilPlaces({ live: true }), host);
	const pass = (seconds: number) =>
		act(async () => {
			for (let second = 0; second < seconds; second++) {
				jest.advanceTimersByTime(1000);
				for (let turn = 0; turn < 20; turn++) await Promise.resolve();
			}
		});
	await pass(2);
	isDown = true;
	await pass(20);
	expect(result.current.support).toBe("ready");
	expect(result.current.machines).toHaveLength(1);
	expect(result.current.error).toBeTruthy();
	const before = spentUsd;
	isDown = false;
	await pass(20);
	expect(result.current.error).toBeNull();
	expect(result.current.costs?.spentUsd).toBeGreaterThan(before);
});
