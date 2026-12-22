import { afterEach, expect, test } from "bun:test";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, render } = await import("@testing-library/react");
const {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	RouterProvider,
} = await import("@tanstack/react-router");
const { useWorkbenchLocation } = await import("./useWorkbenchLocation");

afterEach(cleanup);

test("the workbench stays until the next page is ready", async () => {
	const shown: boolean[] = [];
	const rootRoute = createRootRoute({
		component: () => {
			shown.push(useWorkbenchLocation().isWorkbench);
			return null;
		},
	});
	const next = Promise.withResolvers<void>();
	const router = createRouter({
		routeTree: rootRoute.addChildren([
			createRoute({
				getParentRoute: () => rootRoute,
				path: "/training/experiments/$experimentId",
			}),
			createRoute({
				getParentRoute: () => rootRoute,
				path: "/training/models",
				loader: () => next.promise,
			}),
		]),
		history: createMemoryHistory({
			initialEntries: ["/training/experiments/one"],
		}),
	});
	await act(async () => {
		await router.load();
		render(<RouterProvider router={router} />);
	});
	let navigation: Promise<void> | undefined;
	await act(async () => {
		navigation = router.navigate({ to: "/training/models" });
		await Promise.resolve();
	});
	expect(router.state.location.pathname).toBe("/training/models");
	expect(shown).not.toContain(false);
	await act(async () => {
		next.resolve();
		await navigation;
	});
	expect(shown.at(-1)).toBe(false);
});
