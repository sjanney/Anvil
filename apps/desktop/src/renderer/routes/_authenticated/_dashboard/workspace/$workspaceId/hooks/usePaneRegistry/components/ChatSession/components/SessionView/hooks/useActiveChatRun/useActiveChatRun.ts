import { isActiveRun } from "@anvil/core";
import type { TurnGroup } from "@superset/chat/core";
import { useMemo } from "react";
import { useRunHistory } from "renderer/routes/_authenticated/_dashboard/training/hooks/useRunHistory";
import { anvilRunCardOwners } from "../../../Transcript/utils/anvilRunCardOwners";

/** The run this chat shows that is on the machine now, or else the next one in its queue. */
export function useActiveChatRun(groups: readonly TurnGroup[]): string | null {
	const shown = useMemo(() => anvilRunCardOwners(groups), [groups]);
	const runs = useRunHistory().filter(({ id }) => shown.has(id));
	const active =
		runs.find(({ status }) => isActiveRun(status)) ??
		runs.findLast(({ status }) => status === "queued");
	return active?.id ?? null;
}
