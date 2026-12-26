import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";

export interface PaneFact {
	key: string;
	label: ReactNode;
	/** A fact without a value is left out. */
	value: ReactNode;
	note?: ReactNode;
	/** The number that the page is about. */
	isMain?: boolean;
	/** The note is good news. */
	isGood?: boolean;
}

/** The few numbers to read first, side by side. */
export function PaneFacts({ facts }: { facts: PaneFact[] }) {
	const shown = facts.filter(({ value }) => value != null && value !== "");
	if (shown.length === 0) return null;
	return (
		<dl className="flex flex-wrap gap-x-9 gap-y-3">
			{shown.map(({ key, label, value, note, isMain, isGood }) => (
				<div key={key} className="min-w-0 max-w-full">
					<dt className="truncate text-muted-foreground text-xs">{label}</dt>
					<dd className="flex min-w-0 items-baseline gap-2">
						<span
							className={cn(
								"truncate tabular-nums",
								isMain
									? "font-semibold text-[28px] leading-8 tracking-[-0.02em]"
									: "font-medium text-base leading-8",
							)}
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
