import { Trans } from "@lingui/react/macro";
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
import { LuUsers } from "react-icons/lu";
import { useNow } from "renderer/hooks/useNow";
import { PageHeader } from "renderer/routes/_authenticated/_dashboard/components/PageHeader";
import { StateScreenShell } from "renderer/routes/_authenticated/_dashboard/components/StateScreenShell";
import { BackButton } from "../../../components/BackButton";
import { WorkbenchList } from "../../../components/WorkbenchList";
import { WorkbenchPage } from "../../../components/WorkbenchPage";
import { useListPane } from "../../../hooks/useListPane";
import { useStartTrainingChat } from "../../../hooks/useStartTrainingChat";
import { TEAM_PROMPT } from "../../constants";
import { useTeams } from "../../hooks/useTeams";
import { TeamListRow } from "./components/TeamListRow";
import { TeamPane } from "./components/TeamPane";

const CLOCK_TICK_MS = 30_000;

/** The agent teams, with the tasks of the open one beside the list. */
export function TeamsWorkbench({ id }: { id: string | undefined }) {
	const navigate = useNavigate();
	const startChat = useStartTrainingChat();
	const now = useNow(CLOCK_TICK_MS).getTime();
	const teams = useTeams();
	const { ref, listWidth, isNarrow } = useListPane();
	const openId = id ?? (isNarrow ? null : (teams.data?.[0]?.id ?? null));
	const show = (next: string | undefined) =>
		void navigate({
			to: "/training/teams",
			search: { id: next },
			replace: !isNarrow,
		});

	const isEmpty = !teams.data?.length && !id;
	const showsList = !isEmpty && (!isNarrow || openId === null);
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
				<WorkbenchList width={listWidth} isNarrow={isNarrow}>
					<PageHeader
						reservesWindowControls={isNarrow}
						className="border-border border-b"
						contentClassName="px-3.5 text-[13px]"
						start={
							<h2 className="font-medium">
								<Trans>Teams</Trans>
							</h2>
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
				</WorkbenchList>
			)}
			{openId !== null && (
				<WorkbenchPage isAlone={!showsList}>
					<TeamPane
						key={openId}
						id={openId}
						now={now}
						back={
							showsList ? undefined : (
								<BackButton onClick={() => show(undefined)}>
									<Trans>Teams</Trans>
								</BackButton>
							)
						}
					/>
				</WorkbenchPage>
			)}
		</div>
	);
}
