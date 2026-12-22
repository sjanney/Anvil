import { BRAND } from "@superset/shared/brand";
import { cn } from "@superset/ui/utils";

interface SupersetLogoProps {
	className?: string;
	pulse?: boolean;
}

// ANVIL: Anvil wordmark; the file keeps its upstream name for merges.
export function SupersetLogo({ className, pulse = false }: SupersetLogoProps) {
	return (
		<span className={cn("inline-flex", pulse && "animate-pulse")}>
			<svg
				width="161"
				height="46"
				viewBox="0 0 161 46"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
				className={cn("text-foreground", className)}
				role="img"
				aria-label={BRAND.NAME}
			>
				<g transform="translate(-3.8 1.1) scale(.76)">
					<path
						d="M5 24H59V32.5C49.5 32.5 43.5 36 43.5 41.5C43.5 45.5 46.5 48 52 48.5V56H18V48.5C23.5 48 26.5 45.5 26.5 41.5C26.5 39.5 25.8 38 24.2 37C14.5 36 7.5 31.5 5 24Z"
						fill="currentColor"
					/>
					<rect
						x="30.5"
						y="5"
						width="14"
						height="14"
						rx="1.5"
						transform="rotate(45 37.5 12)"
						fill="#f26b2b"
					/>
				</g>
				<g transform="translate(-19.6 0)">
					<path
						d="M95 16V43.7M95 29.7A10.2 10.2 0 1 1 74.6 29.7A10.2 10.2 0 1 1 95 29.7M106 16V43.7M106 29.2A9.8 9.8 0 0 1 125.6 29.2V43.7M165 16V43.7M177 3.5V43.7"
						stroke="currentColor"
						strokeWidth="6"
					/>
					<path
						d="M132.5 16H139.3L145.3 35.2L151.3 16H158.1L148.7 43.7H141.9Z"
						fill="currentColor"
					/>
					<rect
						x="161.4"
						y="4"
						width="7.2"
						height="7.2"
						rx=".8"
						transform="rotate(45 165 7.6)"
						fill="#f26b2b"
					/>
				</g>
			</svg>
		</span>
	);
}
