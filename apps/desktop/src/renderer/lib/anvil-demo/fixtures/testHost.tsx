import { spyOn } from "bun:test";
import { i18n } from "@superset/i18n";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterContextProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { anvilDemoClient } from "../client";
import { useAnvilDemoStore } from "../store";
import * as host from "../useAnvilHost";

type Answer = (input: never) => unknown;

/**
 * For tests: a host that gives `answers`, by procedure path, and the demo data
 * for the rest. Undo it with `restore`.
 */
export function startTestHost(answers: Record<string, Answer> = {}) {
	// Numbers and dates need a locale.
	i18n.loadAndActivate({ locale: "en", messages: {} });
	useAnvilDemoStore.getState().enable();
	const calls: { path: string; input: unknown }[] = [];
	const node = (target: unknown, path: string[]): unknown =>
		new Proxy(() => {}, {
			get: (_, key: string) =>
				node((target as Record<string, unknown>)[key], [...path, key]),
			apply: async (_, __, [input]) => {
				const name = path.slice(0, -1).join(".");
				calls.push({ path: name, input });
				const answer = answers[name];
				return answer
					? answer(input as never)
					: (target as (input: unknown) => unknown)(input);
			},
		});
	const client = node(anvilDemoClient, []);
	const spy = spyOn(host, "useAnvilHost").mockReturnValue({
		activeHostUrl: "http://test",
		client,
		requireClient: () => client,
		isDemo: false,
		isOffline: false,
	} as never);
	const cache = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	const router = createRouter({
		routeTree: createRootRoute(),
		history: createMemoryHistory(),
	});
	return {
		cache,
		countOf: (path: string) =>
			calls.filter((call) => call.path === path).length,
		wrapper: ({ children }: { children: ReactNode }) => (
			<RouterContextProvider router={router as never}>
				<QueryClientProvider client={cache}>{children}</QueryClientProvider>
			</RouterContextProvider>
		),
		restore: () => {
			spy.mockRestore();
			cache.clear();
			useAnvilDemoStore.getState().disable();
		},
	};
}

/** Lets answered promises, and what follows from them, reach the screen. */
export async function settle() {
	for (let turn = 0; turn < 10; turn++)
		await new Promise((resolve) => setTimeout(resolve, 0));
}
