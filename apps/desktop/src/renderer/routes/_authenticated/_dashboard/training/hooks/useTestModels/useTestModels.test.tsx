import { afterEach, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { cleanup, renderHook, waitFor } = await import("@testing-library/react");
const { LocalHostServiceContext } = await import(
	"renderer/routes/_authenticated/providers/LocalHostServiceProvider"
);
const { useTestModels } = await import("./useTestModels");

afterEach(() => {
	cleanup();
	useAnvilDemoStore.getState().disable();
});

async function open(search?: Parameters<typeof useTestModels>[0]) {
	useAnvilDemoStore.getState().enable();
	const { result } = renderHook(() => useTestModels(search), {
		wrapper: ({ children }: { children: ReactNode }) => (
			<LocalHostServiceContext.Provider
				value={{ activeHostUrl: null } as never}
			>
				<QueryClientProvider client={new QueryClient()}>
					{children}
				</QueryClientProvider>
			</LocalHostServiceContext.Provider>
		),
	});
	await waitFor(() => expect(result.current.isLoading).toBe(false));
	return result.current;
}

test("a link to a model that is gone does not choose another one", async () => {
	const { models, initial } = await open();
	expect(models.length).toBeGreaterThan(1);
	expect(initial).toBe(models[0]);

	const last = models.findLast(({ kind }) => kind === "checkpoint");
	const [run, checkpoint] = last?.key.split("/") ?? [];
	expect((await open({ run, checkpoint })).initial?.key).toBe(last?.key);

	for (const gone of [
		{ run: "gone", checkpoint: "final" },
		{ run, checkpoint: "gone" },
		{ model: "org/gone" },
	])
		expect((await open(gone)).initial).toBeUndefined();
});
