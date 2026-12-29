import type { CodeSelection } from "renderer/routes/_authenticated/components/CodeEditor/CodeEditorAdapter";

type ReadSelection = () => CodeSelection | null;

const readers = new Map<string, ReadSelection>();

/** Lets a pane's context menu read what is selected in the editor inside it. */
export function registerCodeSelection(
	paneId: string,
	read: ReadSelection,
): () => void {
	readers.set(paneId, read);
	return () => {
		if (readers.get(paneId) === read) readers.delete(paneId);
	};
}

export function readCodeSelection(paneId: string): CodeSelection | null {
	return readers.get(paneId)?.() ?? null;
}
