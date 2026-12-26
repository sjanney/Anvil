import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { PANE_SURFACE } from "../../constants";

/** One part of a page: a title, what you can do with it, and its content. */
export function PaneSection({
	title,
	note,
	actions,
	framed = false,
	flush = false,
	className,
	children,
}: {
	title: ReactNode;
	/** A quiet value after the title. */
	note?: ReactNode;
	actions?: ReactNode;
	/** For the one picture that a page is about. The other parts are plain. */
	framed?: boolean;
	/** The rows of a list bring their own padding. */
	flush?: boolean;
	className?: string;
	children?: ReactNode;
}) {
	return (
		<section
			className={cn(
				"min-w-0",
				framed ? cn(PANE_SURFACE, "overflow-hidden") : "border-border border-t",
				className,
			)}
		>
			<div
				className={cn(
					"flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 py-1",
					framed && "px-3",
				)}
			>
				<div className="flex min-w-0 flex-auto items-baseline gap-2">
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
					framed
						? flush
							? "border-border/70 border-t"
							: "px-3 pb-2"
						: // The text of each row lines up with the title.
							flush
							? "-mx-3"
							: "pb-2",
				)}
			>
				{children}
			</div>
		</section>
	);
}
