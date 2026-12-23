import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { useFormatBytes } from "../../hooks/useFormatBytes";
import type { RunWait } from "../../hooks/useRunWaits";

/** Why a queued run has not started, and what changes that. */
export function AnvilRunWait({
	wait,
	waitingFor,
	placeName,
	action,
}: {
	wait: RunWait | undefined;
	/** The run that has to end first. */
	waitingFor?: string;
	/** Set for a run that trains somewhere else. */
	placeName?: string;
	/** Shown when only a person can end the wait. */
	action?: ReactNode;
}) {
	const formatBytes = useFormatBytes();
	if (placeName) return <Trans>Waiting for {placeName}</Trans>;
	if (wait?.reason === "disk" && wait.neededBytes !== null)
		return (
			<span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
				<span>
					{wait.freeBytes === null ? (
						<Trans>
							Needs {formatBytes(wait.neededBytes)} of free disk space
						</Trans>
					) : (
						<Trans>
							Needs {formatBytes(wait.neededBytes)} of free disk space.{" "}
							{formatBytes(wait.freeBytes)} is free.
						</Trans>
					)}
				</span>
				{action}
			</span>
		);
	if (waitingFor) return <Trans>Starts after {waitingFor}</Trans>;
	if (wait?.reason === "gpu") return <Trans>Starts when a GPU is free</Trans>;
	return <Trans>Starts when this machine is free</Trans>;
}
