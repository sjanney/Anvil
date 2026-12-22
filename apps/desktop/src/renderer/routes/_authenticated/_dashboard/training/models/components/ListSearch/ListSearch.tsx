import type { ReactNode } from "react";
import { LuSearch } from "react-icons/lu";

export function ListSearch({
	value,
	label,
	onChange,
	children,
}: {
	value: string;
	label: string;
	onChange: (value: string) => void;
	/** A control at the end of the row. */
	children?: ReactNode;
}) {
	return (
		<div className="flex h-10 shrink-0 items-center gap-2 border-border border-b pr-2 pl-3.5">
			<LuSearch
				aria-hidden
				className="size-3.5 shrink-0 text-muted-foreground"
			/>
			<input
				type="search"
				value={value}
				onChange={(event) => onChange(event.target.value)}
				maxLength={120}
				placeholder={label}
				aria-label={label}
				className="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
			/>
			{children}
		</div>
	);
}
