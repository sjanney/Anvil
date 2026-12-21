import { Trans } from "@lingui/react/macro";
import { runFailure } from "../../training/utils/runFailure";

/** Why a run failed, in plain words, with the output line that says so. */
export function AnvilRunFailure({
	logTail,
	exitCode,
}: {
	logTail: string;
	exitCode: number | null;
}) {
	const { cause, line } = runFailure(logTail, exitCode);
	return (
		<div className="min-w-0 space-y-1.5">
			<p className="text-sm">
				{cause === "gpu-memory" ? (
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
			{line && (
				<p className="cursor-text select-text break-words font-mono text-muted-foreground text-xs leading-5">
					{line}
				</p>
			)}
		</div>
	);
}
