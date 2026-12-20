import { cn } from "@superset/ui/utils";

interface SupersetIconProps {
	className?: string;
}

export function SupersetIcon({ className }: SupersetIconProps) {
	return (
		<svg
			viewBox="0 0 130 70" // ANVIL: anvil mark
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
			className={cn("text-[#eae8e6]", className)}
			aria-label="Anvil"
		>
			{/* The product name never translates (packages/i18n/glossary.md), so
			    it stays a literal rather than a catalog message. */}
			<title>{"Anvil"}</title>
			<path
				d="M0 0H130V10H0ZM20 10H130V20H20ZM40 20H120V30H40ZM60 30H100V40H60ZM60 40H100V50H60ZM40 50H120V60H40ZM30 60H130V70H30Z"
				fill="currentColor"
			/>
		</svg>
	);
}
