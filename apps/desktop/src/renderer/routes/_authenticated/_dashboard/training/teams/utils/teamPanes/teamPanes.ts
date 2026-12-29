import { AGENT_PANE_WIDTH } from "../../../stores/workbenchStore";
import { MIN_PAGE_WIDTH, paneWidths } from "../../../utils/paneWidths";

/**
 * Which of the list, the team and the worker the window shows. The worker is
 * what the person opened last, so the list gives way to it, and then the team.
 */
export function teamPanes({
	available,
	list,
	worker,
	isTeamOpen,
	isWorkerOpen,
}: {
	/** Null before the first measurement. */
	available: number | null;
	list: number;
	worker: number;
	isTeamOpen: boolean;
	isWorkerOpen: boolean;
}) {
	const widths = paneWidths({
		available,
		list,
		agent: worker,
		isAgentOpen: isWorkerOpen,
	});
	const panes = {
		isNarrow: widths.isNarrow,
		listWidth: widths.list,
		workerWidth: widths.agent,
		showsList: !widths.isNarrow || !isTeamOpen,
		showsTeam: isTeamOpen,
		showsWorker: widths.showsAgent,
	};
	if (!isWorkerOpen || widths.showsAgent || available === null) return panes;
	const spare = available - MIN_PAGE_WIDTH;
	const showsTeam = spare >= AGENT_PANE_WIDTH.min;
	return {
		...panes,
		showsList: false,
		showsTeam,
		showsWorker: true,
		workerWidth: showsTeam ? Math.min(worker, spare) : available,
	};
}
