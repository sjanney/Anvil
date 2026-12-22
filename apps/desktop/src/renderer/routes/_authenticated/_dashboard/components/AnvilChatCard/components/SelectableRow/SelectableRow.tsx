import { useLingui } from "@lingui/react/macro";
import { Checkbox } from "@superset/ui/checkbox";
import { cn } from "@superset/ui/utils";
import { type ReactNode, useState } from "react";
import { LuChevronDown } from "react-icons/lu";

/** One line that opens to show its details, and can be picked to ask about. */
export function SelectableRow({
	label,
	note,
	isSelected,
	onSelect,
	children,
}: {
	label: string;
	note?: ReactNode;
	isSelected: boolean;
	onSelect: (isSelected: boolean) => void;
	children: ReactNode;
}) {
	const { t } = useLingui();
	const [isOpen, setIsOpen] = useState(false);
	return (
		<li>
			<div className="flex min-w-0 items-center gap-2.5 pl-3 hover:bg-fill-hover">
				<Checkbox
					aria-label={t({ message: `Select: ${label}` })}
					checked={isSelected}
					onCheckedChange={(checked) => onSelect(checked === true)}
				/>
				<button
					type="button"
					aria-expanded={isOpen}
					onClick={() => setIsOpen(!isOpen)}
					className="flex h-8 min-w-0 flex-1 items-center gap-2.5 pr-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
				>
					<span className="min-w-0 flex-1 truncate">{label}</span>
					{note && (
						<span className="shrink-0 text-muted-foreground text-xs">
							{note}
						</span>
					)}
					<LuChevronDown
						aria-hidden
						className={cn(
							"size-3.5 shrink-0 text-muted-foreground",
							isOpen && "rotate-180",
						)}
					/>
				</button>
			</div>
			{isOpen && (
				<div className="cursor-text select-text pt-1 pr-3 pb-3 pl-[2.375rem] text-xs leading-5">
					{children}
				</div>
			)}
		</li>
	);
}
