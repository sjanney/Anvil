import { BRAND } from "@superset/shared/brand";
import { cn } from "@superset/ui/utils";

interface SupersetLogoProps {
	className?: string;
	pulse?: boolean;
}

// ANVIL: the Anvil mark; the file keeps its upstream name for merges.
export function SupersetLogo({ className, pulse = false }: SupersetLogoProps) {
	return (
		<span className={cn("inline-flex", pulse && "animate-pulse")}>
			<svg
				width="56"
				height="42"
				viewBox="4 14 56 42"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
				className={cn("text-foreground", className)}
				role="img"
				aria-label={BRAND.NAME}
			>
				<path
					d="M4 16H60V28H41V44H50V54H14V44H23V28C12 28 5.5 24 4 16Z"
					fill="currentColor"
				/>
			</svg>
		</span>
	);
}
