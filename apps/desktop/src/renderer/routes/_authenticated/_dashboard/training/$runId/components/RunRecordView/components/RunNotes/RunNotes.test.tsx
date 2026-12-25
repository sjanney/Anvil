import { afterEach, expect, test } from "bun:test";
import { clearDrafts } from "../../../../../hooks/useDraftState";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, fireEvent, render, screen } = await import(
	"@testing-library/react"
);
const { RunNotes } = await import("./RunNotes");

afterEach(() => {
	cleanup();
	clearDrafts("runNotes.");
});

const box = () => screen.getByRole<HTMLTextAreaElement>("textbox");
const type = (value: string) => fireEvent.change(box(), { target: { value } });

function show(onSave: () => Promise<unknown> = async () => {}, runId = "a") {
	return render(
		<RunNotes
			runId={runId}
			hypothesis="Higher rank helps"
			conclusion={null}
			isEnded
			isSaving={false}
			onSave={onSave}
		/>,
	);
}

test("a note comes back after another tab or run was open", () => {
	const { unmount } = show();
	fireEvent.click(screen.getByText("What did this run show?"));
	type("Rank 16 is enough");
	unmount();

	const other = show(undefined, "b");
	expect(screen.queryByRole("textbox")).toBeNull();
	other.unmount();

	show();
	expect(box().value).toBe("Rank 16 is enough");
	expect(document.activeElement).not.toBe(box());
});

test("words typed while a note saves stay in the box", async () => {
	let finish = (_: unknown) => {};
	show(
		() =>
			new Promise((resolve) => {
				finish = resolve;
			}),
	);
	fireEvent.click(screen.getByText("What did this run show?"));
	type("One");
	fireEvent.keyDown(box(), { key: "Enter" });
	type("One and two");
	await act(async () => finish(null));
	expect(box().value).toBe("One and two");
});
