import type { RunStopReason } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { runFailure } from "../../training/utils/runFailure";

/** Why a run failed, in plain words, with the output line that says so. */
export function AnvilRunFailure({
	logTail,
	exitCode,
	stopReason,
	showLine = true,
}: {
	/** False where the output itself is on screen. */
	showLine?: boolean;
	logTail: string;
	exitCode: number | null;
	stopReason?: RunStopReason | null;
}) {
	const { cause, line } = runFailure(logTail, exitCode);
	return (
		<div className="min-w-0 space-y-1.5">
			<p className="text-sm">
				{stopReason === "time_limit" ? (
					<Trans>Anvil stopped this run at its time limit.</Trans>
				) : stopReason === "stalled" ? (
					<Trans>Anvil stopped this run because it made no progress.</Trans>
				) : stopReason === "diverged" ? (
					<Trans>
						Anvil stopped this run because its loss grew too much or was no
						longer a number.
					</Trans>
				) : stopReason === "disk_low" ? (
					<Trans>
						Anvil stopped this run because the disk was almost full.
					</Trans>
				) : stopReason === "budget" ? (
					<Trans>
						Anvil stopped this run because its experiment ran out of time.
					</Trans>
				) : cause === "gpu-memory" ? (
					<Trans>The GPU ran out of memory.</Trans>
				) : cause === "missing-package" ? (
					<Trans>A Python package is missing.</Trans>
				) : cause === "missing-file" ? (
					<Trans>The run could not find a file it needs.</Trans>
				) : cause === "killed" ? (
					<Trans>
						The system stopped the process. It may have run out of memory.
					</Trans>
				) : exitCode !== null ? (
					<Trans>Exited with code {exitCode}</Trans>
				) : (
					<Trans>The run stopped with an error.</Trans>
				)}
			</p>
			{showLine && line && (
				<p className="cursor-text select-text break-words font-mono text-muted-foreground text-xs leading-5">
					{line}
				</p>
			)}
		</div>
	);
}
