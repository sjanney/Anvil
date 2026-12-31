import { useWorkbenchStore } from "../../stores/workbenchStore";
import { paneWidths } from "../../utils/paneWidths";
import { useElementWidth } from "../useElementWidth";

/** The width of the list in a workbench that has no agent pane. */
export function useListPane() {
	const { ref, width } = useElementWidth<HTMLDivElement>();
	const { listWidth: list, agentWidth: agent } = useWorkbenchStore();
	const { list: listWidth, isNarrow } = paneWidths({
		available: width,
		list,
		agent,
		isAgentOpen: false,
	});
	return { ref, listWidth, isNarrow };
}
