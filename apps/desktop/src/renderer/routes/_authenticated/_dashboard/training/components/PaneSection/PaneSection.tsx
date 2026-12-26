import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { PANE_SURFACE } from "../../constants";

/** One framed part of a page: a title, what you can do with it, and its content. */
export function PaneSection({
	title,
	note,
	actions,
	flush = false,
	className,
	children,
}: {
	title: ReactNode;
	/** A quiet value after the title. */
	note?: ReactNode;
	actions?: ReactNode;
	/** The content reaches the frame, as a list of rows does. */
	flush?: boolean;
	className?: string;
	children?: ReactNode;
}) {
	return (
		<section className={cn(PANE_SURFACE, "min-w-0 overflow-hidden", className)}>
			<div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1">
				<div className="flex min-w-0 flex-1 items-baseline gap-2">
					<h3 className="truncate font-medium text-[13px]">{title}</h3>
					{note}
				</div>
				{actions && (
					<div className="flex min-w-0 flex-wrap items-center gap-1.5">
						{actions}
					</div>
				)}
			</div>
			<div
				className={cn(
					"min-w-0 text-[13px]",
					flush ? "border-border/70 border-t" : "px-3 pb-2",
				)}
			>
				{children}
			</div>
		</section>
	);
}
