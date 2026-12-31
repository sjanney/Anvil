import { unfinishedRunStatuses } from "@anvil/core";
import { shortCommand } from "../../../utils/shortCommand";
import type { TrainingRunRow, TrainingRunsFilter } from "../../types";

export interface RunFilter {
	text: string;
	status: TrainingRunsFilter;
	projectId: string | null;
	tag?: string | null;
}

const STATUSES: Record<
	Exclude<TrainingRunsFilter, "all" | "archived">,
	readonly TrainingRunRow["status"][]
> = {
	active: unfinishedRunStatuses,
	finished: ["succeeded"],
	failed: ["failed", "canceled", "interrupted"],
};

export function filterRuns(
	runs: readonly TrainingRunRow[],
	{ text, status, projectId, tag }: RunFilter,
	projectNames: ReadonlyMap<string, string>,
): TrainingRunRow[] {
	const query = text.trim().toLowerCase();
	return runs.filter(
		(run) =>
			(projectId === null || run.projectId === projectId) &&
			(status === "archived") === !!run.archivedAt &&
			(status === "all" ||
				status === "archived" ||
				STATUSES[status].includes(run.status)) &&
			(!tag || !!run.tags?.includes(tag)) &&
			(!query ||
				[
					run.spec.name,
					projectNames.get(run.projectId) ?? "",
					run.configuration?.model ?? "",
					...(run.tags ?? []),
					shortCommand(run.spec).text,
				].some((value) => value.toLowerCase().includes(query))),
	);
}
