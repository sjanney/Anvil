import { afterEach, expect, jest, spyOn, test } from "bun:test";
import {
	settle,
	startTestHost,
} from "renderer/lib/anvil-demo/fixtures/testHost";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, renderHook } = await import("@testing-library/react");
const { focusManager } = await import("@tanstack/react-query");
const { toast } = await import("@superset/ui/sonner");
const { useAnvilRun } = await import("./useAnvilRun");

let host: ReturnType<typeof startTestHost>;

function setVisibility(state: DocumentVisibilityState) {
	Object.defineProperty(document, "visibilityState", {
		configurable: true,
		value: state,
	});
	document.dispatchEvent(new Event("visibilitychange"));
}

afterEach(() => {
	jest.useRealTimers();
	cleanup();
	focusManager.setFocused(undefined);
	Reflect.deleteProperty(document, "visibilityState");
	host.restore();
});

const running = () => ({ id: "run-1", status: "running" });

test("a cancel that fails says so", async () => {
	host = startTestHost({
		"anvilRuns.get": running,
		"anvilRuns.cancel": () => {
			throw new Error("Failed to fetch");
		},
	});
	const toasted = spyOn(toast, "error").mockReturnValue("");
	const { result } = renderHook(() => useAnvilRun("run-1"), host);
	await act(settle);
	act(() => result.current.cancel.mutate());
	await act(settle);
	expect(toasted).toHaveBeenCalledTimes(1);
	toasted.mockRestore();
});

test("a window without the focus follows a run until it is hidden", async () => {
	jest.useFakeTimers();
	host = startTestHost({ "anvilRuns.get": running });
	renderHook(() => useAnvilRun("run-1"), host);
	const pass = (seconds: number) =>
		act(async () => {
			for (let second = 0; second < seconds; second++) {
				jest.advanceTimersByTime(1000);
				for (let turn = 0; turn < 20; turn++) await Promise.resolve();
			}
		});
	await pass(1);
	focusManager.setFocused(false);
	const blurred = host.countOf("anvilRuns.get");
	await pass(10);
	const hidden = host.countOf("anvilRuns.get");
	expect(hidden).toBeGreaterThan(blurred);

	act(() => setVisibility("hidden"));
	await pass(10);
	expect(host.countOf("anvilRuns.get")).toBe(hidden);
});
