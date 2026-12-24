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
			<div className="mt-4 rounded-xl border border-destructive/30 px-4 py-3.5">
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
		<div className="mt-4 rounded-xl border border-border bg-card px-4 py-3.5 text-muted-foreground text-sm">
			{note}
		</div>
	) : null;
}
