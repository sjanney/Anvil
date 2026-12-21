import type { TurnGroup } from "@superset/chat/core";
import type { ToolCall } from "@superset/chat/protocol";
import { anvilRunCall } from "../anvilRunCall";

/** For each training run, the first tool call in the transcript that shows it. */
export function anvilRunCardOwners(
	groups: readonly TurnGroup[],
): ReadonlyMap<string, string> {
	const owners = new Map<string, string>();
	for (const group of groups) {
		for (const entry of group.entries) {
			if (entry.kind !== "item" || entry.item.kind !== "tool_call") continue;
			const run = anvilRunCall(entry.item as ToolCall);
			if (run && !owners.has(run.runId)) owners.set(run.runId, entry.item.id);
		}
	}
	return owners;
}
