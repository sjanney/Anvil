import type { ReactNode } from "react";
import { LuChevronRight } from "react-icons/lu";
import { PageHeader } from "renderer/routes/_authenticated/_dashboard/components/PageHeader";
import { useWindowChromeEnabled } from "renderer/routes/_authenticated/_dashboard/components/WindowChromeScope";

/** The header of the page beside a list: where you are, and what you can do. */
export function TrainingPaneHeader({
	back,
	parent,
	title,
	actions,
}: {
	/** Goes to the list when the window has no room to show both. */
	back?: ReactNode;
	parent?: ReactNode;
	title: ReactNode;
	actions?: ReactNode;
}) {
	const isAlone = useWindowChromeEnabled();
	return (
		<PageHeader
			reservesWindowControls={isAlone}
			className="@container border-border border-b"
			contentClassName="gap-1.5 text-[13px]"
			start={
				<div className="flex min-w-0 items-center gap-1.5">
					{back}
					{parent && (
						<>
							<span className="hidden max-w-40 shrink-0 truncate text-muted-foreground @min-[560px]:inline">
								{parent}
							</span>
							<LuChevronRight
								aria-hidden
								className="hidden size-3 shrink-0 text-muted-foreground @min-[560px]:inline"
							/>
						</>
					)}
					<h1 className="truncate font-medium">{title}</h1>
				</div>
			}
			end={actions}
		/>
	);
}
