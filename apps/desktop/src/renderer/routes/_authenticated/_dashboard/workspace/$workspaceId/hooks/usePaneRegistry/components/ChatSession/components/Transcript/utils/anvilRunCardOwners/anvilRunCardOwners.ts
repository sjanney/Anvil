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
			if (entry.kind === "user_stop") continue;
			const items = entry.kind === "tool_run" ? entry.items : [entry.item];
			for (const item of items) {
				if (item.kind !== "tool_call") continue;
				const run = anvilRunCall(item as ToolCall);
				if (run && !owners.has(run.runId)) owners.set(run.runId, item.id);
			}
		}
	}
	return owners;
}
