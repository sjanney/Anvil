import type { ExperimentStatus } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { Badge } from "@superset/ui/badge";

export function ExperimentStatusBadge({
	status,
	isStalled = false,
}: {
	status: ExperimentStatus;
	/** Nothing runs, and its agent does not continue. */
	isStalled?: boolean;
}) {
	return (
		<Badge
			variant={
				isStalled ? "warning" : status === "achieved" ? "success" : "outline"
			}
			className="shrink-0"
		>
			{isStalled ? (
				<Trans context="experiment status">Stalled</Trans>
			) : status === "active" ? (
				<Trans context="experiment status">Active</Trans>
			) : status === "achieved" ? (
				<Trans context="experiment status">Goal met</Trans>
			) : status === "finished" ? (
				<Trans context="experiment status">Finished</Trans>
			) : (
				<Trans context="experiment status">Stopped</Trans>
			)}
		</Badge>
	);
}
