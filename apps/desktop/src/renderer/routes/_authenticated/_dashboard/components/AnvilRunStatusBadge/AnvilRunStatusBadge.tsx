import type { RunStatus } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import { SpinningIcon } from "@superset/ui/atoms/SpinningIcon";
import { Badge } from "@superset/ui/badge";
import { cn } from "@superset/ui/utils";
import { Loader2 } from "lucide-react";

export function AnvilRunStatusBadge({
	status,
	className,
}: {
	status: RunStatus;
	className?: string;
}) {
	const { t } = useLingui();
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
			{spinning && <SpinningIcon className="size-3" icon={Loader2} />}
			{labels[status]}
		</Badge>
	);
}
