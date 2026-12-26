import { useFormat } from "@superset/i18n/use-format";
import { cn } from "@superset/ui/utils";
import { OPEN_ROW } from "../../../../../constants";
import type { TeamSummary } from "../../../../types";
import { TeamTaskGlyph } from "../../../TeamTaskGlyph";

export function TeamListRow({
	team,
	now,
	isOpen,
	onOpen,
}: {
	team: TeamSummary;
	now: number;
	isOpen: boolean;
	onOpen: () => void;
}) {
	const { formatCompactRelativeTime, formatNumber } = useFormat();
	const status =
		team.status === "finished"
			? "done"
			: team.status === "stopped"
				? "canceled"
				: team.needsAnswer > 0
					? "blocked"
					: team.running > 0
						? "running"
						: "waiting";
	return (
		<li
			className={cn(
				"relative mx-1.5 flex h-[30px] items-center gap-2 rounded-md px-2 text-[13px] hover:bg-fill-hover",
				isOpen && OPEN_ROW,
			)}
		>
			<TeamTaskGlyph status={status} workerState={null} />
			<button
				type="button"
				aria-current={isOpen ? "page" : undefined}
				title={team.name}
				onClick={onOpen}
				className="min-w-0 flex-1 truncate text-left outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset"
			>
				{team.name}
			</button>
			<span className="text-muted-foreground tabular-nums">
				{`${formatNumber(team.done)}/${formatNumber(team.tasks)}`}
			</span>
			<span className="min-w-12 text-right text-muted-foreground text-xs tabular-nums">
				{formatCompactRelativeTime(team.finishedAt ?? team.createdAt, now)}
			</span>
		</li>
	);
}
