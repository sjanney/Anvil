import { buttonVariants } from "@superset/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import type { ComponentType, ReactNode } from "react";

export const RAIL_ICON_CLASS = "size-[18px]";
export const RAIL_ICON_STROKE_WIDTH = 1.75;

export function railButtonClass(isActive: boolean, expanded = false) {
	return cn(
		"relative flex items-center outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ring",
		expanded
			? "h-8 w-full gap-2.5 rounded-lg px-2.5 text-left text-sm"
			: "size-9 justify-center rounded-full",
		isActive
			? "bg-[var(--anvil-selected)] text-foreground"
			: "text-muted-foreground hover:bg-fill-hover hover:text-foreground",
	);
}

interface RailButtonProps {
	label: string;
	icon: ComponentType<{ className?: string; strokeWidth?: number }>;
	isIconFilled?: boolean;
	isActive?: boolean;
	onClick: () => void;
	badge?: ReactNode;
	expanded?: boolean;
	displayLabel?: string;
	primary?: boolean;
}

export function RailButton({
	label,
	icon: Icon,
	isIconFilled = false,
	isActive = false,
	onClick,
	badge,
	expanded = false,
	displayLabel = label,
	primary = false,
}: RailButtonProps) {
	return (
		<Tooltip delayDuration={300}>
			<TooltipTrigger asChild>
				<button
					type="button"
					aria-label={label}
					aria-current={isActive ? "page" : undefined}
					onClick={onClick}
					className={
						primary
							? cn(
									buttonVariants({ size: "sm" }),
									"relative mb-1.5 gap-2 bg-foreground text-background hover:bg-foreground/85",
									expanded
										? "h-9 w-full justify-start rounded-lg px-2.5 text-left"
										: "size-9 rounded-full p-0",
								)
							: railButtonClass(isActive, expanded)
					}
				>
					<Icon
						className={cn(RAIL_ICON_CLASS, "shrink-0")}
						// Omitted, not undefined: react-icons would then drop the glyph's
						// own stroke-width="0" and SVG would draw a 1-unit outline.
						{...(isIconFilled ? {} : { strokeWidth: RAIL_ICON_STROKE_WIDTH })}
					/>
					{expanded && (
						<span className="min-w-0 flex-1 truncate">{displayLabel}</span>
					)}
					{badge}
				</button>
			</TooltipTrigger>
			<TooltipContent side="right">{label}</TooltipContent>
		</Tooltip>
	);
}
