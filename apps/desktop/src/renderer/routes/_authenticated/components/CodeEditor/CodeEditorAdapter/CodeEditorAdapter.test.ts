import { describe, expect, it, mock } from "bun:test";
import { codeFolding, foldEffect, foldedRanges } from "@codemirror/language";
import { EditorState, type TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { createCodeMirrorAdapter } from "./CodeEditorAdapter";

function makeEditor(doc: string) {
	const view = {
		state: EditorState.create({ doc, extensions: [codeFolding()] }),
		focus: mock(() => {}),
		dispatch(spec: TransactionSpec) {
			this.state = this.state.update(spec).state;
		},
	};
	return {
		view,
		adapter: createCodeMirrorAdapter(view as unknown as EditorView),
	};
}

describe("file position reveal", () => {
	it("handles an empty file and positions past its end", () => {
		const { view, adapter } = makeEditor("");
		adapter.revealPosition(900, 900);
		expect(view.state.selection.main.head).toBe(0);
		expect(view.focus).toHaveBeenCalledTimes(1);
	});
	it("clamps the line and column to the current document", () => {
		const { view, adapter } = makeEditor("first\nlast");
		adapter.revealPosition(900, 900);
		expect(view.state.selection.main.head).toBe(view.state.doc.length);
		adapter.revealPosition(0, 0);
		expect(view.state.selection.main.head).toBe(0);
	});
	it("uses one-based columns and defaults to the start of the line", () => {
		const { view, adapter } = makeEditor("first\nsecond");
		adapter.revealPosition(2, 3);
		expect(view.state.selection.main.head).toBe(8);
		adapter.revealPosition(2);
		expect(view.state.selection.main.head).toBe(6);
	});
	it("unfolds the region containing the requested position", () => {
		const { view, adapter } = makeEditor("start\nhidden line\nend");
		view.dispatch({ effects: foldEffect.of({ from: 5, to: 17 }) });
		expect(foldedRanges(view.state).size).toBe(1);
		adapter.revealPosition(2, 4);
		expect(view.state.selection.main.head).toBe(9);
		expect(foldedRanges(view.state).size).toBe(0);
	});
});

describe("selected code", () => {
	function selectedCode(doc: string, anchor: number, head: number) {
		const { view, adapter } = makeEditor(doc);
		view.dispatch({ selection: { anchor, head } });
		return adapter.getSelectedCode();
	}
	it("gives the text and its lines, whichever way it was selected", () => {
		const expected = { text: "\ttwo\nthree", startLine: 2, endLine: 3 };
		expect(selectedCode("one\n\ttwo\nthree", 4, 14)).toEqual(expected);
		expect(selectedCode("one\n\ttwo\nthree", 14, 4)).toEqual(expected);
	});
	it("leaves out a line that the selection only reaches the start of", () => {
		expect(selectedCode("one\ntwo\nthree", 0, 8)).toEqual({
			text: "one\ntwo",
			startLine: 1,
			endLine: 2,
		});
	});
	it("is null for a cursor or for blank space", () => {
		expect(selectedCode("one\n  \ntwo", 2, 2)).toBeNull();
		expect(selectedCode("one\n  \ntwo", 3, 7)).toBeNull();
	});
});
