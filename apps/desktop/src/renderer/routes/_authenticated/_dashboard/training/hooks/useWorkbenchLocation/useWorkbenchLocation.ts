import { useParams, useRouterState, useSearch } from "@tanstack/react-router";
import type { TrainingRunsFilter } from "../../types";

/** Sections under /training that have their own page and not the runs list. */
const OTHER_SECTIONS = /^\/training\/(models|playground|evals|compute)(\/|$)/;

/** What the address asks the workbench to show. */
export function useWorkbenchLocation() {
	const pathname = useRouterState({
		select: (state) => state.location.pathname.replace(/\/$/, ""),
	});
	const params = useParams({ strict: false }) as {
		runId?: string;
		experimentId?: string;
	};
	const search = useSearch({ strict: false }) as {
		runs?: string;
		newRun?: true;
		dataset?: string;
		status?: TrainingRunsFilter;
		projectId?: string;
	};
	const isCompare = pathname === "/training/compare";
	return {
		pathname,
		isWorkbench: !OTHER_SECTIONS.test(pathname),
		isIndex: pathname === "/training",
		runId: params.runId ?? null,
		experimentId: params.experimentId ?? null,
		comparedIds: isCompare
			? [...new Set((search.runs ?? "").split(",").filter(Boolean))]
			: [],
		newRun: search.newRun === true,
		dataset: search.dataset,
		status: pathname === "/training" ? search.status : undefined,
		projectId: pathname === "/training" ? search.projectId : undefined,
	};
}
