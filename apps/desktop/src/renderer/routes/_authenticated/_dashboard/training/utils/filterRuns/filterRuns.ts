import { shortCommand } from "../../../utils/shortCommand";
import type { TrainingRunRow, TrainingRunsFilter } from "../../types";

export interface RunFilter {
	text: string;
	status: TrainingRunsFilter;
	projectId: string | null;
}

const STATUSES: Record<
	Exclude<TrainingRunsFilter, "all">,
	TrainingRunRow["status"][]
> = {
	active: ["queued", "running", "canceling"],
	finished: ["succeeded"],
	failed: ["failed", "canceled", "interrupted"],
};

export function filterRuns(
	runs: readonly TrainingRunRow[],
	{ text, status, projectId }: RunFilter,
	projectNames: ReadonlyMap<string, string>,
): TrainingRunRow[] {
	const query = text.trim().toLowerCase();
	return runs.filter(
		(run) =>
			(projectId === null || run.projectId === projectId) &&
			(status === "all" || STATUSES[status].includes(run.status)) &&
			(!query ||
				[
					run.spec.name,
					projectNames.get(run.projectId) ?? "",
					run.configuration?.model ?? "",
					shortCommand(run.spec).text,
				].some((value) => value.toLowerCase().includes(query))),
	);
}
