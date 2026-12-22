import type { RunStatus } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import { SpinningIcon } from "@superset/ui/atoms/SpinningIcon";
import { Badge } from "@superset/ui/badge";
import { cn } from "@superset/ui/utils";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { CompletedMark } from "./components/CompletedMark";

export function AnvilRunStatusBadge({
	status,
	className,
}: {
	status: RunStatus;
	className?: string;
}) {
	const { t } = useLingui();
	const [firstStatus] = useState(status);
	const changed = status !== firstStatus;
	const labels: Record<RunStatus, string> = {
		queued: t({ message: "Queued", context: "training run status" }),
		running: t({ message: "Running", context: "training run status" }),
		canceling: t({ message: "Stopping", context: "training run status" }),
		succeeded: t({ message: "Completed", context: "training run status" }),
		failed: t({ message: "Failed", context: "training run status" }),
		canceled: t({ message: "Canceled", context: "training run status" }),
		interrupted: t({ message: "Stopped", context: "training run status" }),
	};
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
				{labels[status]}
			</span>
		</Badge>
	);
}
