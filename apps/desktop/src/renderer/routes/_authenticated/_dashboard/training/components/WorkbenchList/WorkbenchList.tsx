import type { ReactNode } from "react";
import { ResizablePanel } from "renderer/screens/main/components/ResizablePanel";
import { RUN_LIST_WIDTH, useWorkbenchStore } from "../../stores/workbenchStore";

/** The list at the left of a workbench. All workbenches share its saved width. */
export function WorkbenchList({
	width,
	isNarrow,
	children,
}: {
	width: number;
	/** The list fills the window, so it has no handle. */
	isNarrow: boolean;
	children: ReactNode;
}) {
	const setListWidth = useWorkbenchStore((state) => state.setListWidth);
	return (
		<ResizablePanel
			disabled={isNarrow}
			width={width}
			onWidthChange={setListWidth}
			minWidth={RUN_LIST_WIDTH.min}
			maxWidth={RUN_LIST_WIDTH.max}
			handleSide="right"
			onDoubleClickHandle={() => setListWidth(RUN_LIST_WIDTH.initial)}
			className="flex min-h-0 flex-col bg-background"
		>
			{children}
		</ResizablePanel>
	);
}
