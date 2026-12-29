import { QUOTED_REPLY_MAX_CHARS } from "@superset/chat/core";
import type { CodeSelection } from "renderer/routes/_authenticated/components/CodeEditor/CodeEditorAdapter";

/**
 * The location comes first, so the quote card shows it as its title.
 * Code too long for a quote is sent as its location: the agent can read the file.
 */
export function codeQuote(path: string, selection: CodeSelection): string {
	const { text, startLine, endLine } = selection;
	const lines =
		startLine === endLine ? `L${startLine}` : `L${startLine}-L${endLine}`;
	const location = `${path}:${lines}`;
	const quote = `${location}\n${text}`;
	return quote.length > QUOTED_REPLY_MAX_CHARS ? location : quote;
}

/** Null when the output is too long for a quote. */
export function terminalQuote(text: string): string | null {
	const quote = `Terminal output:\n${text}`;
	return quote.length > QUOTED_REPLY_MAX_CHARS ? null : quote;
}
