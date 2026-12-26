import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import type { ReactNode } from "react";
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
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="max-w-4xl space-y-4 px-4 pt-3 pb-10 text-[13px]">
					<p className="max-w-prose select-text whitespace-pre-wrap">
						{team.goal}
					</p>
					{team.conclusion && (
						<p className="max-w-prose select-text whitespace-pre-wrap rounded-lg bg-fill-hover px-3.5 py-2.5">
							{team.conclusion}
						</p>
					)}
					<section>
						<div className="flex h-7 items-center gap-3 px-2 text-muted-foreground text-xs tabular-nums">
							<h2 className="flex-1">
								<Trans>
									{done} of {total} tasks done
								</Trans>
							</h2>
							{isActive ? (
								<Trans>
									{running} of {limit} workers
								</Trans>
							) : team.status === "finished" ? (
								<Trans context="agent team">Finished</Trans>
							) : (
								<Trans context="agent team">Stopped</Trans>
							)}
						</div>
						<ul className="border-border border-b">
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
					</section>
				</div>
			</main>
		</div>
	);
}
