import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";

interface RecordSectionProps {
	title: ReactNode;
	children: ReactNode;
	className?: string;
}

export function RecordSection({
	title,
	children,
	className,
}: RecordSectionProps) {
	return (
		<section className={cn("mt-10 max-w-[760px]", className)}>
			<h2 className="mb-3 text-[15px] font-semibold text-foreground">
				{title}
			</h2>
			{children}
		</section>
	);
}
