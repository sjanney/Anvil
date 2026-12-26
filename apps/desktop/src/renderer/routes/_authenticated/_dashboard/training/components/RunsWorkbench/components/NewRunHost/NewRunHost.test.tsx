import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import {
	settle,
	startTestHost,
} from "renderer/lib/anvil-demo/fixtures/testHost";
import { LORA_RANK_16_RECORD } from "../../../../fixtures";
import { clearDrafts } from "../../../../hooks/useDraftState";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, fireEvent, render } = await import(
	"@testing-library/react"
);
const folderImport = await import(
	"renderer/routes/_authenticated/_dashboard/components/AddRepositoryModals/hooks/useFolderFirstImport"
);
const { NewRunHost } = await import("./NewRunHost");

let importSpy: ReturnType<typeof spyOn>;
let host: ReturnType<typeof startTestHost>;

beforeEach(() => {
	importSpy = spyOn(folderImport, "useFolderFirstImport").mockReturnValue({
		start: async () => null,
	} as never);
});

afterEach(() => {
	cleanup();
	clearDrafts("newRun.");
	clearDrafts("changeRun.");
	importSpy.mockRestore();
	host.restore();
});

const field = (id: string) =>
	document.getElementById(id) as HTMLInputElement | null;

test("a link to a model does not keep the name of an older draft", async () => {
	host = startTestHost();
	const show = (model?: string) =>
		render(
			<NewRunHost
				isOpen
				dataset={undefined}
				model={model}
				defaultProjectId={undefined}
				onOpenChange={() => {}}
				onStarted={() => {}}
				onAskAgent={() => {}}
			/>,
			host,
		);
	const older = show();
	await act(settle);
	fireEvent.change(field("anvil-name") as HTMLInputElement, {
		target: { value: "Older idea" },
	});
	older.unmount();

	show("org/new-model");
	await act(settle);
	expect(field("fine-tune-model")?.value).toBe("org/new-model");
	expect(field("anvil-name")?.value).toBe("new-model");
});

test("a changed run opens with its settings, and leaves the other form as it was", async () => {
	host = startTestHost();
	const show = (from?: typeof LORA_RANK_16_RECORD) =>
		render(
			<NewRunHost
				isOpen
				dataset={undefined}
				model={undefined}
				from={from}
				defaultProjectId={undefined}
				onOpenChange={() => {}}
				onStarted={() => {}}
				onAskAgent={() => {}}
			/>,
			host,
		);
	const typed = show();
	await act(settle);
	fireEvent.change(field("anvil-name") as HTMLInputElement, {
		target: { value: "My idea" },
	});
	typed.unmount();

	const changed = show(LORA_RANK_16_RECORD);
	await act(settle);
	expect(field("anvil-run-spec")?.value).toContain(
		LORA_RANK_16_RECORD.spec.name,
	);
	changed.unmount();

	show();
	await act(settle);
	expect(field("anvil-name")?.value).toBe("My idea");
});
