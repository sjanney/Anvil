import type { RunStatus } from "@anvil/core";
import { SpinningIcon } from "@superset/ui/atoms/SpinningIcon";
import { Badge } from "@superset/ui/badge";
import { cn } from "@superset/ui/utils";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useRunStatusLabel } from "../../training/hooks/useRunStatusLabel";
import { CompletedMark } from "./components/CompletedMark";

export function AnvilRunStatusBadge({
	status,
	className,
}: {
	status: RunStatus;
	className?: string;
}) {
	const label = useRunStatusLabel()(status);
	const [firstStatus] = useState(status);
	const changed = status !== firstStatus;
	const spinning = status === "running" || status === "canceling";
	return (
		<Badge
			className={cn(
				"transition-colors duration-300",
				status === "failed" &&
					"border-destructive/40 bg-destructive/10 text-destructive",
				spinning &&
					"border-[var(--anvil-ink-blue)]/40 text-[var(--anvil-ink-blue)]",
				(status === "canceled" || status === "interrupted") &&
					"text-muted-foreground",
				className,
			)}
			variant={status === "succeeded" ? "secondary" : "outline"}
		>
			<span
				key={status}
				className={cn(
					"inline-flex items-center gap-1",
					changed &&
						"motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-90 motion-safe:duration-300",
				)}
			>
				{spinning && <SpinningIcon className="size-3" icon={Loader2} />}
				{status === "succeeded" && <CompletedMark draw={changed} />}
				{label}
			</span>
		</Badge>
	);
}
