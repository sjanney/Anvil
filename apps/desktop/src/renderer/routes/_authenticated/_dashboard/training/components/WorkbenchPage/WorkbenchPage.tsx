import type { ReactNode } from "react";
import { WindowChromeScope } from "renderer/routes/_authenticated/_dashboard/components/WindowChromeScope";

/** The page of the open entry, beside the list or alone in a narrow window. */
export function WorkbenchPage({
	isAlone,
	children,
}: {
	isAlone: boolean;
	children: ReactNode;
}) {
	return (
		<WindowChromeScope enabled={isAlone}>
			<div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background">
				{children}
			</div>
		</WindowChromeScope>
	);
}
