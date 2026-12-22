import { cn } from "@superset/ui/utils";
import { type ReactNode, useId, useState } from "react";
import { LuChevronRight } from "react-icons/lu";
import { AnvilCollapse } from "../AnvilCollapse";

/** A label that shows or hides the content below it. */
export function AnvilDisclosure({
	label,
	defaultOpen = false,
	className,
	triggerClassName,
	children,
}: {
	label: ReactNode;
	/** When this changes, the content opens or closes to match. */
	defaultOpen?: boolean;
	className?: string;
	triggerClassName?: string;
	children: ReactNode;
}) {
	const contentId = useId();
	const [open, setOpen] = useState(defaultOpen);
	const [lastDefault, setLastDefault] = useState(defaultOpen);
	if (lastDefault !== defaultOpen) {
		setLastDefault(defaultOpen);
		setOpen(defaultOpen);
	}
	return (
		<div className={cn("min-w-0", className)}>
			<button
				type="button"
				aria-expanded={open}
				aria-controls={open ? contentId : undefined}
				onClick={() => setOpen(!open)}
				className={cn(
					"flex w-fit items-center gap-1 rounded-sm text-left transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
					triggerClassName,
				)}
			>
				<LuChevronRight
					aria-hidden
					className={cn(
						"-ml-1 size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ease-out motion-reduce:transition-none",
						open && "rotate-90",
					)}
				/>
				{label}
			</button>
			<AnvilCollapse open={open} id={contentId}>
				{children}
			</AnvilCollapse>
		</div>
	);
}
