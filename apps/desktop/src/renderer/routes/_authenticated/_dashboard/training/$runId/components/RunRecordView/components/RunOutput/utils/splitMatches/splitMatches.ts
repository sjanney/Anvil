/** Cuts a text at each match. Every second part is a match. Case does not count. */
export function splitMatches(text: string, query: string) {
	if (!query) return [text];
	const literal = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	return text.split(new RegExp(`(${literal})`, "gi"));
}
