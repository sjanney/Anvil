import { hashString } from "../../../../utils/hashString";

/**
 * The ID of the run that a plan card starts in a slot. It is the same each
 * time, so a card knows its runs after a restart and never starts them twice.
 */
export function cardRunId(scope: string, source: string, slot: number): string {
	const key = JSON.stringify([scope, source, slot]);
	const hex = [2166136261, 16777619, 3339675911, 709607]
		.map((seed) => hashString(key, seed).toString(16).padStart(8, "0"))
		.join("");
	return [
		hex.slice(0, 8),
		hex.slice(8, 12),
		`8${hex.slice(13, 16)}`,
		`8${hex.slice(17, 20)}`,
		hex.slice(20),
	].join("-");
}
