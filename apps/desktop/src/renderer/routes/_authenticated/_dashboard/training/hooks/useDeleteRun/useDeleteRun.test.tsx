import { afterEach, expect, test } from "bun:test";
import {
	settle,
	startTestHost,
} from "renderer/lib/anvil-demo/fixtures/testHost";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useQuery } = await import("@tanstack/react-query");
const { useDeleteRun } = await import("./useDeleteRun");

let host: ReturnType<typeof startTestHost>;

afterEach(() => {
	cleanup();
	host.restore();
});

test("the page of a deleted run can leave before the other pages load again", async () => {
	host = startTestHost({ "anvilRuns.remove": () => null });
	const runsKey = ["anvil-training", "http://test"];
	host.cache.setQueryData([...runsKey, "list"], [{ id: "a" }, { id: "b" }]);
	let asked = 0;
	const { result } = renderHook(() => {
		useQuery({
			queryKey: [...runsKey, "run", "a"],
			queryFn: () => ++asked,
		});
		useQuery({
			queryKey: [...runsKey, "compute"],
			queryFn: () => new Promise(() => {}),
			initialData: {},
			staleTime: Number.POSITIVE_INFINITY,
		});
		return useDeleteRun();
	}, host);
	await act(settle);
	let hasLeft = false;
	act(() =>
		result.current.mutate(
			{ id: "a" },
			{
				onSuccess: () => {
					hasLeft = true;
				},
			},
		),
	);
	await act(settle);
	expect(hasLeft).toBe(true);
	expect(asked).toBe(1);
	expect(host.cache.getQueryData<unknown>([...runsKey, "list"])).toEqual([
		{ id: "b" },
	]);
});
