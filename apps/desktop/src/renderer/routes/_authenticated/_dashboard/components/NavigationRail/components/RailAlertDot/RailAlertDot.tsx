import { useFormat } from "@superset/i18n/use-format";
import { cn } from "@superset/ui/utils";

interface RailAlertDotProps {
	className?: string;
	/** ANVIL: a number in place of the dot. */
	count?: number;
}

export function RailAlertDot({ className, count }: RailAlertDotProps) {
	const { formatNumber } = useFormat();
	if (count)
		return (
			<span
				aria-hidden="true"
				className={cn(
					"min-w-4 shrink-0 rounded-full bg-red-500 px-1 text-center font-medium text-[10px] text-highlight-foreground leading-4 tabular-nums",
					className,
				)}
			>
				{formatNumber(count)}
			</span>
		);
	return (
		<span
			aria-hidden="true"
			className={cn("size-1.5 shrink-0 rounded-full bg-red-500", className)}
		/>
	);
}
