import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Progress } from "@superset/ui/progress";
import type { ReactNode } from "react";
import { PaneBody } from "../../../components/PaneBody";
import { PaneSection } from "../../../components/PaneSection";
import { PaneSummary } from "../../../components/PaneSummary";
import { TrainingPaneHeader } from "../../../components/TrainingPaneHeader";
import type { TeamDetails, TeamTask } from "../../types";
import { tasksThatNeedYou } from "../../utils/tasksThatNeedYou";
import { TeamTaskRow } from "./components/TeamTaskRow";
import { WaitingTask } from "./components/WaitingTask";

export function TeamView({
	team,
	now,
	back,
	isStopping,
	openTaskId,
	onOpenTask,
	onStop,
	onStopTask,
	onContinueTask,
	onOpenLead,
}: {
	team: TeamDetails;
	now: number;
	back?: ReactNode;
	isStopping: boolean;
	/** The task whose worker is beside this page. */
	openTaskId: string | undefined;
	onOpenTask: (id: string) => void;
	onStop: () => void;
	onStopTask: (id: string) => void;
	/** Without a message the task starts again as it was. */
	onContinueTask: (id: string, message?: string) => Promise<unknown>;
	/** Absent when the lead has no workspace. */
	onOpenLead?: () => void;
}) {
	const { formatNumber } = useFormat();
	const { tasks } = team;
	const isActive = team.status === "active";
	const count = (...statuses: TeamTask["status"][]) =>
		tasks.filter(({ status }) => statuses.includes(status)).length;
	const waiting = isActive ? tasksThatNeedYou(tasks) : [];
	const done = formatNumber(count("done"));
	const total = formatNumber(tasks.length);
	const running = formatNumber(count("starting", "running"));
	const limit = formatNumber(team.maxWorkers);

	return (
		<div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
			<TrainingPaneHeader
				back={back}
				title={team.name}
				actions={
					<>
						{onOpenLead && (
							<Button size="xs" variant="outline" onClick={onOpenLead}>
								<Trans>Open the lead</Trans>
							</Button>
						)}
						{isActive && (
							<Button
								size="xs"
								variant="outline"
								disabled={isStopping}
								onClick={onStop}
							>
								<Trans>Stop team</Trans>
							</Button>
						)}
					</>
				}
			/>
			<PaneBody
				summary={
					<PaneSummary
						title={
							<Trans>
								{done} of {total} tasks done
							</Trans>
						}
					>
						<p className="select-text whitespace-pre-wrap">{team.goal}</p>
					</PaneSummary>
				}
			>
				<Progress
					aria-hidden
					value={tasks.length ? (count("done") / tasks.length) * 100 : 0}
					className="h-1"
				/>
				{team.conclusion && (
					<p className="select-text whitespace-pre-wrap border-border border-t pt-2.5">
						{team.conclusion}
					</p>
				)}
				{waiting.length > 0 && (
					<PaneSection flush title={<Trans>Needs you</Trans>}>
						<ul>
							{waiting.map((task) => (
								<WaitingTask
									key={task.id}
									task={task}
									onOpen={() => onOpenTask(task.id)}
									onContinue={(message) => onContinueTask(task.id, message)}
								/>
							))}
						</ul>
					</PaneSection>
				)}
				<PaneSection
					flush
					title={<Trans>Tasks</Trans>}
					actions={
						<span className="text-muted-foreground text-xs tabular-nums">
							{" "}
							{isActive ? (
								<Trans>
									{running} of {limit} workers
								</Trans>
							) : team.status === "finished" ? (
								<Trans context="agent team">Finished</Trans>
							) : (
								<Trans context="agent team">Stopped</Trans>
							)}
						</span>
					}
				>
					<ul>
						{tasks.map((task) => (
							<TeamTaskRow
								key={task.id}
								task={task}
								now={now}
								isTeamActive={isActive}
								isOpen={task.id === openTaskId}
								onOpen={() => onOpenTask(task.id)}
								onStop={() => onStopTask(task.id)}
								onRestart={() => void onContinueTask(task.id).catch(() => {})}
							/>
						))}
					</ul>
				</PaneSection>
			</PaneBody>
		</div>
	);
}
