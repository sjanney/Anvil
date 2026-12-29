import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { StatusTag } from "../../../../../components/StatusTag";
import { ROW_RULE } from "../../../../../constants";
import { useTaskStatusLabel } from "../../../../hooks/useTaskStatusLabel";
import type { TeamTask } from "../../../../types";
import { TeamTaskGlyph } from "../../../TeamTaskGlyph";
import { TaskAnswer } from "./components/TaskAnswer";

/** A task that does not go on without a person, and the way to solve it. */
export function WaitingTask({
	task,
	onOpen,
	onContinue,
}: {
	task: TeamTask;
	onOpen: () => void;
	onContinue: (message?: string) => Promise<unknown>;
}) {
	const statusLabel = useTaskStatusLabel()(task);
	const { status, reason } = task;
	return (
		<li className={ROW_RULE}>
			<div className="flex h-8 items-center gap-2 px-3">
				<TeamTaskGlyph status={status} workerState={task.workerState} />
				<button
					type="button"
					title={task.title}
					onClick={onOpen}
					className="min-w-0 truncate rounded-sm text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
				>
					{task.title}
				</button>
				<StatusTag
					tone={status === "failed" ? "problem" : "warning"}
					className="ml-auto shrink-0"
				>
					{statusLabel}
				</StatusTag>
			</div>
			<div className="grid gap-2 pr-3 pb-3 pl-[34px] empty:hidden">
				{(status === "blocked" || status === "failed") && (
					<>
						{reason && (
							<p className="max-h-60 max-w-[80ch] select-text overflow-y-auto whitespace-pre-wrap break-words">
								{reason}
							</p>
						)}
						<TaskAnswer onSend={onContinue} />
					</>
				)}
				{status === "running" && (
					<Button
						size="xs"
						variant="outline"
						className="w-fit"
						onClick={onOpen}
					>
						<Trans>Open the worker</Trans>
					</Button>
				)}
				{status === "canceled" && (
					<>
						<p>
							<Trans>Other tasks wait for this one.</Trans>
						</p>
						<Button
							size="xs"
							variant="outline"
							className="w-fit"
							onClick={() => void onContinue().catch(() => {})}
						>
							<Trans context="team task">Start again</Trans>
						</Button>
					</>
				)}
			</div>
		</li>
	);
}
