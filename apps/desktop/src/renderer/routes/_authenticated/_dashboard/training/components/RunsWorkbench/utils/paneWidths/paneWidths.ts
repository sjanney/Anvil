import {
	AGENT_PANE_WIDTH,
	RUN_LIST_WIDTH,
} from "../../../../stores/workbenchStore";

const MIN_PAGE_WIDTH = 440;

/**
 * Fits the panes in the window. The page keeps its minimum, so the agent and
 * then the list give way. The saved widths stay as the person set them.
 */
export function paneWidths({
	available,
	list,
	agent,
	isAgentOpen,
}: {
	/** Null before the first measurement. */
	available: number | null;
	list: number;
	agent: number;
	isAgentOpen: boolean;
}) {
	if (available === null)
		return {
			isNarrow: false,
			hasAgentRoom: false,
			showsAgent: false,
			list,
			agent,
		};
	const spare = available - MIN_PAGE_WIDTH;
	const hasAgentRoom = spare >= RUN_LIST_WIDTH.min + AGENT_PANE_WIDTH.min;
	const showsAgent = isAgentOpen && hasAgentRoom;
	const agentWidth = showsAgent
		? Math.min(agent, spare - RUN_LIST_WIDTH.min)
		: agent;
	return {
		isNarrow: spare < RUN_LIST_WIDTH.min,
		hasAgentRoom,
		showsAgent,
		agent: agentWidth,
		list: Math.max(
			RUN_LIST_WIDTH.min,
			Math.min(list, spare - (showsAgent ? agentWidth : 0)),
		),
	};
}
