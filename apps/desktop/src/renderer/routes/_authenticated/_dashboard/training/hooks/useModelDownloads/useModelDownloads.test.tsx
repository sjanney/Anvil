import { afterEach, expect, test } from "bun:test";
import {
	settle,
	startTestHost,
} from "renderer/lib/anvil-demo/fixtures/testHost";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, fireEvent, render, renderHook, screen } = await import(
	"@testing-library/react"
);
const { Alerter } = await import("@superset/ui/atoms/Alert");
const { useModelDownloads } = await import("./useModelDownloads");

let host: ReturnType<typeof startTestHost>;

afterEach(() => {
	cleanup();
	host.restore();
});

test("Escape on the question about a large model cancels the download", async () => {
	host = startTestHost({
		"anvilRuns.modelSize": () => ({ bytes: 5e9 }),
	});
	render(<Alerter />);
	const { result } = renderHook(() => useModelDownloads(), host);
	await act(settle);
	act(() => result.current.download.mutate("org/large"));
	await act(settle);
	fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
	await act(settle);
	expect(result.current.download.isPending).toBe(false);
	expect(host.countOf("anvilRuns.downloadModel")).toBe(0);
});
