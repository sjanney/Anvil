import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { PANE_SURFACE } from "../../constants";

export interface PaneFact {
	key: string;
	label: ReactNode;
	/** A fact without a value is left out. */
	value: ReactNode;
	note?: ReactNode;
	/** The note is good news. */
	isGood?: boolean;
}

/** The few numbers to read first, side by side. */
export function PaneFacts({ facts }: { facts: PaneFact[] }) {
	const shown = facts.filter(({ value }) => value != null && value !== "");
	if (shown.length === 0) return null;
	return (
		<dl className={cn(PANE_SURFACE, "flex flex-wrap gap-px overflow-hidden")}>
			{shown.map(({ key, label, value, note, isGood }) => (
				<div
					key={key}
					// The outline fills the 1px gaps, so each line of cells has its own rules.
					className="min-w-32 flex-1 px-3 py-2 outline outline-border/70"
				>
					<dt className="truncate text-muted-foreground text-xs">{label}</dt>
					<dd className="flex min-w-0 items-baseline gap-2">
						<span
							className="truncate font-medium text-base tabular-nums"
							title={typeof value === "string" ? value : undefined}
						>
							{value}
						</span>
						{note && (
							<span
								className={cn(
									"shrink-0 text-xs tabular-nums",
									isGood ? "text-[var(--anvil-good)]" : "text-muted-foreground",
								)}
							>
								{note}
							</span>
						)}
					</dd>
				</div>
			))}
		</dl>
	);
}
