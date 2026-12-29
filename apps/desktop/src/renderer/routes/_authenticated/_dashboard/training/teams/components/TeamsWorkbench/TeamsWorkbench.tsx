import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@superset/ui/empty";
import { useNavigate } from "@tanstack/react-router";
import { LuArrowLeft, LuPlus, LuUsers } from "react-icons/lu";
import { useNow } from "renderer/hooks/useNow";
import { PageHeader } from "renderer/routes/_authenticated/_dashboard/components/PageHeader";
import { StateScreenShell } from "renderer/routes/_authenticated/_dashboard/components/StateScreenShell";
import { WindowChromeScope } from "renderer/routes/_authenticated/_dashboard/components/WindowChromeScope";
import { ResizablePanel } from "renderer/screens/main/components/ResizablePanel";
import { useElementWidth } from "../../../hooks/useElementWidth";
import { useStartTrainingChat } from "../../../hooks/useStartTrainingChat";
import {
	RUN_LIST_WIDTH,
	useWorkbenchStore,
} from "../../../stores/workbenchStore";
import { TEAM_PROMPT } from "../../constants";
import { useTeams } from "../../hooks/useTeams";
import { teamPanes } from "../../utils/teamPanes";
import { TeamListRow } from "./components/TeamListRow";
import { TeamPane } from "./components/TeamPane";

const CLOCK_TICK_MS = 30_000;

/** The agent teams, the tasks of the open one, and the worker of the open task. */
export function TeamsWorkbench({
	id,
	taskId,
}: {
	id: string | undefined;
	taskId: string | undefined;
}) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const startChat = useStartTrainingChat();
	const store = useWorkbenchStore();
	const now = useNow(CLOCK_TICK_MS).getTime();
	const { ref, width } = useElementWidth<HTMLDivElement>();
	const teams = useTeams();
	const panes = teamPanes({
		available: width,
		list: store.listWidth,
		worker: store.agentWidth,
		isTeamOpen: id !== undefined,
		isWorkerOpen: id !== undefined && taskId !== undefined,
	});
	const { isNarrow } = panes;
	const openId = id ?? (isNarrow ? null : (teams.data?.[0]?.id ?? null));
	const show = (next: string | undefined, task?: string) =>
		void navigate({
			to: "/training/teams",
			search: { id: next, task },
			replace: !isNarrow,
		});

	const isEmpty = !teams.data?.length && !id;
	const showsList = !isEmpty && panes.showsList;
	return (
		<div ref={ref} className="flex h-full min-h-0 w-full min-w-0 flex-1">
			{isEmpty && (
				<StateScreenShell>
					{teams.error ? (
						<p
							role="alert"
							className="flex h-full items-center justify-center text-muted-foreground text-sm"
						>
							{errorMessage(teams.error)}
						</p>
					) : (
						!teams.isPending && (
							<Empty className="h-full">
								<EmptyHeader>
									<EmptyMedia variant="icon">
										<LuUsers />
									</EmptyMedia>
									<EmptyTitle>
										<Trans>No agent teams yet</Trans>
									</EmptyTitle>
									<EmptyDescription>
										<Trans>
											Ask an agent to split a large job. Each worker gets its
											own workspace, and you can follow all of them here.
										</Trans>
									</EmptyDescription>
								</EmptyHeader>
								<EmptyContent>
									<Button size="sm" onClick={() => startChat(TEAM_PROMPT)}>
										<Trans>Start a team</Trans>
									</Button>
								</EmptyContent>
							</Empty>
						)
					)}
				</StateScreenShell>
			)}
			{showsList && (
				<ResizablePanel
					disabled={isNarrow}
					width={panes.listWidth}
					onWidthChange={store.setListWidth}
					minWidth={RUN_LIST_WIDTH.min}
					maxWidth={RUN_LIST_WIDTH.max}
					handleSide="right"
					onDoubleClickHandle={() => store.setListWidth(RUN_LIST_WIDTH.initial)}
					className="flex min-h-0 flex-col bg-background"
				>
					<PageHeader
						reservesWindowControls={isNarrow}
						className="border-border border-b"
						contentClassName="px-3.5 text-[13px]"
						start={
							<h2 className="font-medium">
								<Trans>Teams</Trans>
							</h2>
						}
						end={
							<Button
								variant="ghost"
								size="icon-xs"
								aria-label={t`Start a team`}
								title={t`Start a team`}
								className="text-muted-foreground"
								onClick={() => startChat(TEAM_PROMPT)}
							>
								<LuPlus aria-hidden className="size-4" />
							</Button>
						}
					/>
					<ul className="min-h-0 flex-1 overflow-y-auto py-1.5">
						{teams.data?.map((team) => (
							<TeamListRow
								key={team.id}
								team={team}
								now={now}
								isOpen={team.id === openId}
								onOpen={() => show(team.id)}
							/>
						))}
					</ul>
				</ResizablePanel>
			)}
			{openId !== null && (
				<WindowChromeScope enabled={!showsList}>
					<div className="flex min-w-0 flex-1 overflow-hidden bg-background">
						<TeamPane
							key={openId}
							id={openId}
							now={now}
							openTaskId={taskId}
							onOpenTask={(task) => show(openId, task)}
							showsTeam={panes.showsTeam || !panes.showsWorker}
							showsWorker={panes.showsWorker}
							workerWidth={panes.workerWidth}
							back={
								showsList ? undefined : (
									<Button
										variant="ghost"
										size="xs"
										className="-ml-2 shrink-0 text-muted-foreground"
										onClick={() => show(undefined)}
									>
										<LuArrowLeft aria-hidden />
										<Trans>Teams</Trans>
									</Button>
								)
							}
						/>
					</div>
				</WindowChromeScope>
			)}
		</div>
	);
}
