import { afterEach, expect, mock, test } from "bun:test";
import { i18n } from "@superset/i18n";
import { clearDrafts, patchDraft } from "../../hooks/useDraftState";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { cleanup, fireEvent, render, screen } = await import(
	"@testing-library/react"
);
const { FINE_TUNE_DEFAULTS } = await import("./components/FineTuneFields");
const { NewRunDialog } = await import("./NewRunDialog");

afterEach(() => {
	cleanup();
	clearDrafts("test.");
});

i18n.loadAndActivate({ locale: "en", messages: {} });

function show({ isLaunching = false, guidedAvailable = true } = {}) {
	const props = {
		onOpenChange: mock(),
		onLaunch: mock(),
		onAskAgent: mock(),
		onAddProject: mock(),
	};
	render(
		<NewRunDialog
			open
			projects={[{ id: "project", name: "Project" }]}
			draftKey="test"
			isLaunching={isLaunching}
			guidedAvailable={guidedAvailable}
			launchError={null}
			{...props}
		/>,
	);
	return props;
}

test("the dialog stays open while a run starts, to show an error", () => {
	const { onOpenChange } = show({ isLaunching: true, guidedAvailable: false });
	fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
	expect(onOpenChange).not.toHaveBeenCalled();
});

test("the press that opens the review cannot also start the run", () => {
	patchDraft("test.fineTune", FINE_TUNE_DEFAULTS, {
		model: "org/model",
		dataset: "org/data",
	});
	const { onLaunch } = show();
	fireEvent.change(screen.getByLabelText("Name"), {
		target: { value: "Test" },
	});
	const review = screen.getByRole("button", { name: "Review" });
	review.focus();
	fireEvent.click(review);
	const start = screen.getByRole("button", { name: "Start run" });
	expect(document.activeElement).toBe(start);
	// The browser clicks for each repeat of a held Enter that nothing prevents.
	if (fireEvent.keyDown(start, { key: "Enter", repeat: true }))
		fireEvent.click(start);
	fireEvent.click(start, { detail: 2 });
	expect(onLaunch).not.toHaveBeenCalled();

	fireEvent.click(start, { detail: 1 });
	expect(onLaunch).toHaveBeenCalledTimes(1);
});
