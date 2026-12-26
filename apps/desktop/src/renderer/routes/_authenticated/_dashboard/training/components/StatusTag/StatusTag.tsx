import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";

const TONES = {
	highlight:
		"bg-highlight/16 text-[color-mix(in_oklab,var(--highlight)_65%,var(--foreground))]",
	warning:
		"bg-warning/16 text-[color-mix(in_oklab,var(--warning)_65%,var(--foreground))]",
	problem:
		"bg-destructive/16 text-[color-mix(in_oklab,var(--destructive)_65%,var(--foreground))]",
};

/** A state that asks for attention. A state that asks for nothing stays plain text. */
export function StatusTag({
	tone,
	className,
	children,
}: {
	tone: keyof typeof TONES;
	className?: string;
	children: ReactNode;
}) {
	return (
		<span
			className={cn(
				"inline-block truncate align-middle rounded-[4px] px-1.5 text-xs leading-[18px]",
				TONES[tone],
				className,
			)}
		>
			{children}
		</span>
	);
}
