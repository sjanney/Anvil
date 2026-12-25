import { afterEach, beforeEach, expect, test } from "bun:test";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, fireEvent, render, screen } = await import(
	"@testing-library/react"
);
const {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	RouterProvider,
} = await import("@tanstack/react-router");
const { useDesktopNoticeDismissalsStore } = await import(
	"renderer/stores/desktop-notice-dismissals"
);
const { useDraftState } = await import(
	"renderer/routes/_authenticated/_dashboard/training/hooks/useDraftState"
);
const { AnvilTour } = await import("./AnvilTour");
const { useAnvilTourStore } = await import("./stores/anvilTourStore");

beforeEach(() => {
	useDesktopNoticeDismissalsStore.setState({ dismissedAt: {} });
	useAnvilTourStore.setState({ step: null });
});
afterEach(cleanup);

function RecipeDraft() {
	const [recipe] = useDraftState("newRun.recipe", "lora");
	return <output>{recipe}</output>;
}

async function start(onboardedAt: Date) {
	const rootRoute = createRootRoute({
		component: () => (
			<>
				<AnvilTour onboardedAt={onboardedAt} />
				<RecipeDraft />
			</>
		),
	});
	const router = createRouter({
		routeTree: rootRoute.addChildren([
			createRoute({ getParentRoute: () => rootRoute, path: "$" }),
		]),
		history: createMemoryHistory({ initialEntries: ["/workspaces"] }),
	});
	await act(async () => {
		await router.load();
		render(<RouterProvider router={router} />);
	});
	return router;
}

const click = (name: string) =>
	act(async () => {
		fireEvent.click(screen.getByRole("button", { name }));
	});

test("a new person gets the tour once, over the real pages", async () => {
	const router = await start(new Date());
	expect(router.state.location.pathname).toBe("/training");
	await click("Next");
	expect(router.state.location.pathname).toBe("/new-workspace");
	await click("Close tour");
	expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
	cleanup();

	const again = await start(new Date());
	expect(again.state.location.pathname).toBe("/workspaces");
});

test("an update shows no tour, and the Help menu can open it", async () => {
	const router = await start(new Date(0));
	expect(router.state.location.pathname).toBe("/workspaces");
	await act(async () => useAnvilTourStore.getState().open());
	expect(router.state.location.pathname).toBe("/training");
});

test("the last button opens the form with the tiny text model", async () => {
	const router = await start(new Date());
	await act(async () => useAnvilTourStore.getState().goTo(7));
	await click("Open tiny text model");
	expect(router.state.location.pathname).toBe("/training");
	expect(router.state.location.search).toEqual({ newRun: true });
	expect(screen.getByRole("status").textContent).toBe("tiny-text");
	expect(screen.queryByRole("button", { name: "Close tour" })).toBeNull();
});
