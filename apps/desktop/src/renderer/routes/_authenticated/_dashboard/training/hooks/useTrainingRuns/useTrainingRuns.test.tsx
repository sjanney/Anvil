import { afterEach, expect, jest, mock, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
	settle,
	startTestHost,
} from "renderer/lib/anvil-demo/fixtures/testHost";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, renderHook, waitFor } = await import(
	"@testing-library/react"
);
const { LocalHostServiceContext } = await import(
	"renderer/routes/_authenticated/providers/LocalHostServiceProvider"
);
const { useTrainingRuns } = await import("./useTrainingRuns");

afterEach(() => {
	jest.useRealTimers();
	cleanup();
	useAnvilDemoStore.getState().disable();
});

let isHostDown = false;

/** Makes every request of the demo host fail while `isHostDown`, as a restarting host does. */
function addHostOutage() {
	useAnvilDemoStore.getState().update((demo) => {
		const { runs } = demo;
		return Object.defineProperty({ ...demo }, "runs", {
			enumerable: true,
			get: () => {
				if (isHostDown) throw new Error("Failed to fetch");
				return runs;
			},
		});
	});
}

function renderRuns() {
	isHostDown = false;
	useAnvilDemoStore.getState().enable();
	addHostOutage();
	const cache = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	const rendered = renderHook(() => useTrainingRuns(), {
		wrapper: ({ children }: { children: ReactNode }) => (
			<LocalHostServiceContext.Provider
				value={{ activeHostUrl: null } as never}
			>
				<QueryClientProvider client={cache}>{children}</QueryClientProvider>
			</LocalHostServiceContext.Provider>
		),
	});
	return { ...rendered, cache };
}

test("a failed refresh keeps the runs and says that it is trying again", async () => {
	const { result, cache } = renderRuns();
	await waitFor(() => expect(result.current.runs.length).toBeGreaterThan(0));
	const count = result.current.runs.length;

	isHostDown = true;
	await act(() => cache.refetchQueries());
	await waitFor(() => expect(result.current.isRetrying).toBe(true));
	expect(result.current.runs).toHaveLength(count);
	expect(result.current.error).toBeNull();
});

test("the list asks again by itself after a failed refresh", async () => {
	jest.useFakeTimers();
	const { result } = renderRuns();
	const pass = () =>
		act(async () => {
			jest.advanceTimersByTime(3000);
			for (let turn = 0; turn < 20; turn++) await Promise.resolve();
		});
	await pass();
	isHostDown = true;
	await pass();
	await pass();
	expect(result.current.isRetrying).toBe(true);

	isHostDown = false;
	await pass();
	await pass();
	expect(result.current.isRetrying).toBe(false);
});

test("a started run does not wait for the other pages to load again", async () => {
	let isStarted = false;
	const host = startTestHost({
		"anvilRuns.launch": () => {
			isStarted = true;
			return { id: "new" };
		},
		"anvilRuns.compute": () => (isStarted ? new Promise(() => {}) : null),
	});
	const { result } = renderHook(() => useTrainingRuns(true), host);
	await act(settle);
	const onSuccess = mock();
	act(() =>
		result.current.launch.mutate(
			{ projectId: "p", spec: {} as never },
			{ onSuccess },
		),
	);
	await act(settle);
	host.restore();
	expect(onSuccess).toHaveBeenCalledTimes(1);
});
