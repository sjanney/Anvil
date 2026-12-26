import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { AnvilRunFailure } from "../../../../../../components/AnvilRunFailure";
import { AnvilRunWait } from "../../../../../../components/AnvilRunWait";
import type { RunWait } from "../../../../../../hooks/useRunWaits";
import { isContactLost } from "../../../../../../utils/runPlace";
import type { RunRecord } from "../../../../../types";

/** Says why a run is not running or did not finish. */
export function RunStatusNote({
	run,
	placeName,
	wait,
	waitAction,
}: {
	run: RunRecord;
	placeName?: string | null;
	wait?: RunWait;
	waitAction?: ReactNode;
}) {
	if (run.status === "failed")
		return (
			<div className="rounded-lg border border-destructive/30 px-3 py-2.5">
				<AnvilRunFailure
					logTail={run.logTail}
					exitCode={run.exitCode}
					stopReason={run.stopReason}
					showLine={false}
				/>
			</div>
		);
	const hasCheckpoint = run.artifacts.checkpoints.length > 0;
	const note =
		run.status === "queued" ? (
			<AnvilRunWait
				wait={wait}
				placeName={placeName ?? undefined}
				action={waitAction}
			/>
		) : run.status === "canceling" && !isContactLost(run) ? (
			<Trans>
				Saving a checkpoint, then stopping. This can take 30 seconds.
			</Trans>
		) : run.status === "interrupted" ? (
			hasCheckpoint ? (
				<Trans>
					Stopped because Anvil closed. Resume continues from the last
					checkpoint.
				</Trans>
			) : (
				<Trans>
					Stopped because Anvil closed. The run saved no checkpoint, so it has
					to start again.
				</Trans>
			)
		) : null;
	return note ? (
		<div className="rounded-lg border border-border/70 bg-[var(--anvil-surface)] px-3 py-2.5 text-[13px] text-muted-foreground">
			{note}
		</div>
	) : null;
}
