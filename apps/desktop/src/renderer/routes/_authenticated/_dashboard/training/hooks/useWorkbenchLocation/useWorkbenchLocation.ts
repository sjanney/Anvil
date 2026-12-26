import { useParams, useRouterState, useSearch } from "@tanstack/react-router";
import type { TrainingRunsFilter } from "../../types";

/** Sections under /training that have their own page and not the runs list. */
const OTHER_SECTIONS =
	/^\/training\/(models|playground|evals|compute|teams)(\/|$)/;

/** What the page on screen asks the workbench to show. The address changes earlier, while the next page still loads. */
export function useWorkbenchLocation() {
	const pathname = useRouterState({
		select: (state) =>
			(state.matches.at(-1)?.pathname ?? "").replace(/\/$/, ""),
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
		proposal?: string;
		model?: string;
		result?: string;
	};
	const isCompare = pathname === "/training/compare";
	return {
		pathname,
		isWorkbench: !OTHER_SECTIONS.test(pathname),
		// A run plan opens on the index, which is then a page like any other.
		isIndex: pathname === "/training" && !search.proposal,
		proposalId: search.proposal ?? null,
		runId: params.runId ?? null,
		experimentId: params.experimentId ?? null,
		comparedIds: isCompare
			? [...new Set((search.runs ?? "").split(",").filter(Boolean))]
			: [],
		newRun: search.newRun === true,
		dataset: search.dataset,
		model: search.model,
		/** The folder of a shared result to show. */
		resultFolder: pathname === "/training" ? search.result : undefined,
		status: pathname === "/training" ? search.status : undefined,
		projectId: pathname === "/training" ? search.projectId : undefined,
	};
}
