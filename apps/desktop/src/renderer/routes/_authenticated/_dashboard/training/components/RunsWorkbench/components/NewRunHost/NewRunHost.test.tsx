import { afterEach, expect, spyOn, test } from "bun:test";
import {
	settle,
	startTestHost,
} from "renderer/lib/anvil-demo/fixtures/testHost";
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

const importSpy = spyOn(folderImport, "useFolderFirstImport");
let host: ReturnType<typeof startTestHost>;

afterEach(() => {
	cleanup();
	clearDrafts("newRun.");
	importSpy.mockRestore();
	host.restore();
});

const field = (id: string) =>
	document.getElementById(id) as HTMLInputElement | null;

test("a link to a model does not keep the name of an older draft", async () => {
	importSpy.mockReturnValue({ start: async () => null } as never);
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
