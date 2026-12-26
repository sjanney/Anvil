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
import { TeamTaskRow } from "./components/TeamTaskRow";

export function TeamView({
	team,
	now,
	back,
	isStopping,
	onStop,
	onStopTask,
	onAnswer,
	onOpenLead,
	onOpenWorker,
	onOpenRun,
}: {
	team: TeamDetails;
	now: number;
	back?: ReactNode;
	isStopping: boolean;
	onStop: () => void;
	onStopTask: (id: string) => void;
	onAnswer: (id: string, message: string) => Promise<unknown>;
	/** Absent when the lead has no workspace. */
	onOpenLead?: () => void;
	onOpenWorker: (task: TeamTask) => void;
	onOpenRun: (id: string) => void;
}) {
	const { formatNumber } = useFormat();
	const { tasks } = team;
	const isActive = team.status === "active";
	const count = (...statuses: TeamTask["status"][]) =>
		tasks.filter(({ status }) => statuses.includes(status)).length;
	const titles = new Map(tasks.map(({ key, title }) => [key, title]));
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
					<p className="select-text whitespace-pre-wrap rounded-lg border border-border/70 bg-[var(--anvil-surface)] px-3 py-2.5">
						{team.conclusion}
					</p>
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
					<ul className="divide-y divide-border">
						{tasks.map((task) => (
							<TeamTaskRow
								key={task.id}
								task={task}
								now={now}
								canStop={isActive}
								dependencies={task.dependsOn.map(
									(key) => titles.get(key) ?? key,
								)}
								onOpen={
									task.workspaceId && task.terminalId
										? () => onOpenWorker(task)
										: undefined
								}
								onStop={() => onStopTask(task.id)}
								onAnswer={(message) => onAnswer(task.id, message)}
								onOpenRun={onOpenRun}
							/>
						))}
					</ul>
				</PaneSection>
			</PaneBody>
		</div>
	);
}
