import { Skeleton } from "@superset/ui/skeleton";
import type { ReactNode } from "react";

/** Takes the place of the data while it loads, or when there is none. */
export function ChatCardNotice({ children }: { children?: ReactNode }) {
	return children ? (
		<p className="px-3 py-4 text-muted-foreground text-sm">{children}</p>
	) : (
		<div aria-hidden className="p-3">
			<Skeleton className="h-40 w-full" />
		</div>
	);
}
