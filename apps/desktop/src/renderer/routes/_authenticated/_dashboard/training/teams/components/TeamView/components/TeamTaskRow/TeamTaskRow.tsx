import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import { LuRotateCcw, LuSquare } from "react-icons/lu";
import { StatusTag } from "../../../../../components/StatusTag";
import { ROW_RULE } from "../../../../../constants";
import { useTaskStatusLabel } from "../../../../hooks/useTaskStatusLabel";
import type { TeamTask } from "../../../../types";
import { TeamTaskGlyph } from "../../../TeamTaskGlyph";

const STOPPABLE = ["waiting", "starting", "running", "blocked"];
const RESTARTABLE = ["failed", "canceled"];

export function TeamTaskRow({
	task,
	now,
	isTeamActive,
	isOpen,
	onOpen,
	onStop,
	onRestart,
}: {
	task: TeamTask;
	now: number;
	isTeamActive: boolean;
	/** Its worker is beside the list. */
	isOpen: boolean;
	onOpen: () => void;
	onStop: () => void;
	onRestart: () => void;
}) {
	const { t } = useLingui();
	const { formatCompactRelativeTime } = useFormat();
	const statusLabel = useTaskStatusLabel()(task);
	const { title } = task;
	const time = task.finishedAt ?? task.startedAt;
	const needsYou =
		task.status === "running" && task.workerState === "needs_input";
	return (
		<li className={ROW_RULE}>
			<div
				className={cn(
					"relative flex h-8 items-center gap-2 px-3 hover:bg-fill-hover",
					isOpen && "bg-fill-selected hover:bg-fill-selected",
				)}
			>
				<TeamTaskGlyph status={task.status} workerState={task.workerState} />
				<button
					type="button"
					aria-current={isOpen || undefined}
					title={title}
					onClick={onOpen}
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
				<span className="relative z-10 flex w-6 shrink-0 justify-center">
					{isTeamActive && STOPPABLE.includes(task.status) && (
						<Button
							variant="ghost"
							size="icon-xs"
							aria-label={t`Stop ${title}`}
							title={t`Stop`}
							className="text-muted-foreground"
							onClick={onStop}
						>
							<LuSquare aria-hidden className="size-2.5 fill-current" />
						</Button>
					)}
					{isTeamActive && RESTARTABLE.includes(task.status) && (
						<Button
							variant="ghost"
							size="icon-xs"
							aria-label={t`Start ${title} again`}
							title={t({ message: "Start again", context: "team task" })}
							className="text-muted-foreground"
							onClick={onRestart}
						>
							<LuRotateCcw aria-hidden className="size-3.5" />
						</Button>
					)}
				</span>
			</div>
		</li>
	);
}
