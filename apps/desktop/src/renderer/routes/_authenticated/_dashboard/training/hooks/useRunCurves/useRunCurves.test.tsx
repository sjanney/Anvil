import { afterEach, expect, jest, test } from "bun:test";
import { startTestHost } from "renderer/lib/anvil-demo/fixtures/testHost";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useRunCurves } = await import("./useRunCurves");

let host: ReturnType<typeof startTestHost>;

afterEach(() => {
	jest.useRealTimers();
	cleanup();
	host.restore();
});

test("the curve of a run grows until the run ends", async () => {
	jest.useFakeTimers();
	let status = "running";
	const samples: unknown[] = [];
	host = startTestHost({
		"anvilRuns.get": () => {
			samples.push({ step: samples.length, values: {} });
			return { status, progress: { samples: [...samples] } };
		},
	});
	const { result } = renderHook(() => useRunCurves(["run-1"]), host);
	const pass = (seconds: number) =>
		act(async () => {
			for (let second = 0; second < seconds; second++) {
				jest.advanceTimersByTime(1000);
				for (let turn = 0; turn < 20; turn++) await Promise.resolve();
			}
		});
	await pass(3);
	expect(result.current.get("run-1")).toHaveLength(1);
	await pass(10);
	expect(result.current.get("run-1")?.length).toBeGreaterThan(1);

	status = "succeeded";
	await pass(10);
	const last = host.countOf("anvilRuns.get");
	await pass(20);
	expect(host.countOf("anvilRuns.get")).toBe(last);
});
