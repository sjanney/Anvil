import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { type ReactNode, useId, useState } from "react";
import { LuExternalLink, LuSquare } from "react-icons/lu";
import { StatusTag } from "../../../../../components/StatusTag";
import { ROW_RULE } from "../../../../../constants";
import { useTaskStatusLabel } from "../../../../hooks/useTaskStatusLabel";
import type { TeamTask } from "../../../../types";
import { TeamTaskGlyph } from "../../../TeamTaskGlyph";
import { TaskAnswer } from "./components/TaskAnswer";

const STOPPABLE = ["waiting", "starting", "running", "blocked"];

export function TeamTaskRow({
	task,
	dependencies,
	now,
	canStop,
	onOpen,
	onStop,
	onAnswer,
	onOpenRun,
}: {
	task: TeamTask;
	/** Titles of the tasks that this one waits for. */
	dependencies: string[];
	now: number;
	canStop: boolean;
	/** Absent until the task has a worker. */
	onOpen?: () => void;
	onStop: () => void;
	/** Sends a message to a worker that is blocked or has failed. */
	onAnswer: (message: string) => Promise<unknown>;
	onOpenRun: (id: string) => void;
}) {
	const { t } = useLingui();
	const { formatCompactRelativeTime, formatNumber } = useFormat();
	const statusLabel = useTaskStatusLabel()(task);
	const needsAnswer =
		canStop && (task.status === "blocked" || task.status === "failed");
	// The question of a blocked worker shows at once.
	const [isExpanded, setExpanded] = useState(needsAnswer);
	const detailsId = useId();
	const { title, report } = task;
	const time = task.finishedAt ?? task.startedAt;
	const needsYou =
		task.status === "running" && task.workerState === "needs_input";
	const details: { key: string; label: ReactNode; value: ReactNode }[] = [
		{ key: "result", label: <Trans>Result</Trans>, value: report?.summary },
		{ key: "reason", label: <Trans>Reason</Trans>, value: task.reason },
		{ key: "checks", label: <Trans>Checks</Trans>, value: report?.checks },
		{
			key: "files",
			label: <Trans>Files</Trans>,
			value: report?.files.length ? (
				<span className="break-all font-mono text-xs">
					{report.files.join("\n")}
				</span>
			) : null,
		},
		{
			key: "runs",
			label: <Trans context="training section">Runs</Trans>,
			value: report?.runIds.length ? (
				<span className="flex flex-wrap gap-x-3">
					{report.runIds.map((id, index) => (
						<button
							key={id}
							type="button"
							className="text-link hover:underline"
							onClick={() => onOpenRun(id)}
						>
							{t`Run ${formatNumber(index + 1)}`}
						</button>
					))}
				</span>
			) : null,
		},
		{
			key: "branch",
			label: <Trans>Branch</Trans>,
			value: task.branch && (
				<span className="break-all font-mono text-xs">{task.branch}</span>
			),
		},
		{
			key: "after",
			label: <Trans context="team task that must be done first">After</Trans>,
			value: dependencies.join(", "),
		},
		{
			key: "instructions",
			label: <Trans>Instructions</Trans>,
			value: task.instructions,
		},
	];

	return (
		<li className={ROW_RULE}>
			<div className="group/row relative flex h-8 items-center gap-2 px-3 hover:bg-fill-hover">
				<TeamTaskGlyph status={task.status} workerState={task.workerState} />
				<button
					type="button"
					aria-expanded={isExpanded}
					aria-controls={isExpanded ? detailsId : undefined}
					title={title}
					onClick={() => setExpanded(!isExpanded)}
					className="min-w-0 flex-1 truncate text-left outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset"
				>
					{title}
				</button>
				{task.status === "failed" ? (
					<StatusTag tone="problem">{statusLabel}</StatusTag>
				) : task.status === "blocked" || needsYou ? (
					<StatusTag tone="warning">{statusLabel}</StatusTag>
				) : (
					<span className="shrink-0 truncate text-muted-foreground">
						{statusLabel}
					</span>
				)}
				<span className="hidden w-16 shrink-0 truncate text-right text-muted-foreground text-xs @min-[560px]:inline">
					{task.agent}
				</span>
				<span className="hidden w-16 shrink-0 whitespace-nowrap text-right text-muted-foreground text-xs tabular-nums @min-[440px]:inline">
					{time !== null && formatCompactRelativeTime(time, now)}
				</span>
				<span className="relative z-10 grid w-12 shrink-0 grid-cols-2 justify-items-center">
					{canStop && STOPPABLE.includes(task.status) && (
						<Button
							variant="ghost"
							size="icon-xs"
							aria-label={t`Stop ${title}`}
							title={t`Stop`}
							className="col-start-1 text-muted-foreground"
							onClick={onStop}
						>
							<LuSquare aria-hidden className="size-2.5 fill-current" />
						</Button>
					)}
					{onOpen && (
						<Button
							variant="ghost"
							size="icon-xs"
							aria-label={t`Open the worker of ${title}`}
							title={t`Open the worker`}
							className="col-start-2 text-muted-foreground"
							onClick={onOpen}
						>
							<LuExternalLink aria-hidden className="size-3.5" />
						</Button>
					)}
				</span>
			</div>
			{isExpanded && (
				<dl
					id={detailsId}
					className="grid select-text grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 pt-1 pr-3 pb-3 pl-[34px]"
				>
					{details
						.filter(({ value }) => value)
						.map(({ key, label, value }) => (
							<div key={key} className="contents">
								<dt className="text-muted-foreground">{label}</dt>
								<dd className="min-w-0 whitespace-pre-wrap break-words">
									{value}
								</dd>
							</div>
						))}
					{needsAnswer && (
						<div className="col-start-2">
							<TaskAnswer onSend={onAnswer} />
						</div>
					)}
				</dl>
			)}
		</li>
	);
}
