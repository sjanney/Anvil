import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Spinner } from "@superset/ui/spinner";

export interface SetupStatus {
	state: "idle" | "running" | "failed" | "canceled" | "done";
	problem: "offline" | "disk-full" | "python" | "other" | null;
	/** What pip says now, or why it failed. */
	detail: string | null;
	isReady: boolean;
}

function Problem({ problem }: Pick<SetupStatus, "problem">) {
	if (problem === "offline")
		return (
			<Trans>
				Anvil could not reach the Python package server. Check your connection.
			</Trans>
		);
	if (problem === "disk-full")
		return <Trans>The disk is full. Free some space, then try again.</Trans>;
	if (problem === "python")
		return (
			<Trans>
				Anvil needs Python 3.10 or newer. Install it from python.org.
			</Trans>
		);
	return null;
}

/** If this machine can fine-tune, and a button that makes it so. */
export function TrainingSetupNotice({
	status: { state, problem, detail, isReady },
	showsReady = false,
	isBusy,
	error,
	onStart,
	onCancel,
}: {
	status: SetupStatus;
	showsReady?: boolean;
	isBusy: boolean;
	error: string | null;
	onStart: () => void;
	onCancel: () => void;
}) {
	if (isReady)
		return showsReady ? (
			<p className="text-muted-foreground text-xs">
				<Trans>This Python has the packages for fine-tuning.</Trans>
			</p>
		) : null;
	const isRunning = state === "running";
	const hasFailed = state === "failed";
	return (
		<div className="flex max-w-lg items-start gap-3 rounded-md border px-3 py-2.5">
			<div className="min-w-0 flex-1 space-y-1 text-xs">
				<p className="flex items-center gap-2 font-medium text-[13px]">
					{isRunning && <Spinner className="size-3.5" />}
					{isRunning ? (
						<Trans>Setting up training</Trans>
					) : hasFailed ? (
						<Trans>Training could not be set up</Trans>
					) : (
						<Trans>Fine-tuning needs more Python packages</Trans>
					)}
				</p>
				<p className="text-muted-foreground">
					{isRunning ? (
						<Trans>
							This can take several minutes. You can leave this page.
						</Trans>
					) : hasFailed ? (
						<Problem problem={problem} />
					) : (
						<Trans>
							Anvil can install them in its own Python, so yours does not
							change. They can take 6 GB of disk space.
						</Trans>
					)}
				</p>
				{(isRunning || hasFailed) && detail && (
					<p
						className={
							isRunning
								? "truncate font-mono text-[11px] text-muted-foreground"
								: "break-words font-mono text-[11px] text-muted-foreground"
						}
					>
						{detail}
					</p>
				)}
				{error && (
					<p role="alert" className="text-destructive">
						{error}
					</p>
				)}
			</div>
			<Button
				type="button"
				size="xs"
				variant={isRunning ? "ghost" : "outline"}
				disabled={isBusy}
				onClick={isRunning ? onCancel : onStart}
			>
				{isRunning ? (
					<Trans>Cancel</Trans>
				) : hasFailed ? (
					<Trans>Try again</Trans>
				) : (
					<Trans>Set up training</Trans>
				)}
			</Button>
		</div>
	);
}
