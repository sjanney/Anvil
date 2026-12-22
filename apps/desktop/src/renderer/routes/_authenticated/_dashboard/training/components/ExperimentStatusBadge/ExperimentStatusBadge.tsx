import type { ExperimentStatus } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { Badge } from "@superset/ui/badge";

export function ExperimentStatusBadge({
	status,
}: {
	status: ExperimentStatus;
}) {
	return (
		<Badge
			variant={status === "achieved" ? "success" : "outline"}
			className="shrink-0"
		>
			{status === "active" ? (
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
