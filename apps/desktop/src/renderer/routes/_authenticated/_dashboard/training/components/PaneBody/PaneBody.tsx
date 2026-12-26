import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";

/** The scrolling part of a page. What you look up less often goes beside the rest when there is room. */
export function PaneBody({
	summary,
	aside,
	children,
}: {
	/** Goes across the full width, above both columns. */
	summary?: ReactNode;
	aside?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="@container min-h-0 flex-1 overflow-y-auto">
			<div className="max-w-6xl space-y-4 px-4 pt-4 pb-10 text-[13px]">
				{summary}
				<div
					className={cn(
						"grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4",
						aside && "@min-[900px]:grid-cols-[minmax(0,1fr)_20rem]",
					)}
				>
					<div className="flex min-w-0 flex-col gap-4">{children}</div>
					{aside && <div className="flex min-w-0 flex-col gap-4">{aside}</div>}
				</div>
			</div>
		</div>
	);
}
