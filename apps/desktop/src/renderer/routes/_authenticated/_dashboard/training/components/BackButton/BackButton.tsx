import { Button } from "@superset/ui/button";
import type { ReactNode } from "react";
import { LuArrowLeft } from "react-icons/lu";

/** Goes from a page back to its list in a narrow window. */
export function BackButton({
	onClick,
	children,
}: {
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<Button
			variant="ghost"
			size="xs"
			className="-ml-2 shrink-0 text-muted-foreground"
			onClick={onClick}
		>
			<LuArrowLeft aria-hidden />
			{children}
		</Button>
	);
}
