import { Trans, useLingui } from "@lingui/react/macro";
import { alert } from "@superset/ui/atoms/Alert";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { StateScreenShell } from "renderer/routes/_authenticated/_dashboard/components/StateScreenShell";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useTeam } from "../../../../hooks/useTeam";
import { TeamView } from "../../../TeamView";

export function TeamPane({
	id,
	now,
	back,
}: {
	id: string;
	now: number;
	back?: ReactNode;
}) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const { team, stopTeam, stopTask, answerTask } = useTeam(id);
	const { data } = team;

	if (!data)
		return (
			<StateScreenShell>
				{!team.isPending && (
					<div className="flex h-full items-center justify-center text-muted-foreground text-sm">
						<Trans>This team is not on this machine.</Trans>
					</div>
				)}
			</StateScreenShell>
		);

	const openAgent = (agent: {
		workspaceId: string;
		terminalId: string | null;
		chatSessionId: string | null;
	}) =>
		void navigateToWorkspace(agent.workspaceId, navigate, {
			search: agent.chatSessionId
				? { sessionId: agent.chatSessionId }
				: { terminalId: agent.terminalId ?? undefined },
		});
	const confirmStop = () =>
		alert({
			title: t`Stop this team?`,
			description: t`All its workers stop now. Their workspaces and branches stay.`,
			actions: [
				{ label: t`Cancel`, variant: "outline", onClick: () => {} },
				{
					label: t`Stop team`,
					variant: "destructive",
					onClick: () => stopTeam.mutate(),
				},
			],
		});
	const { lead } = data;
	return (
		<TeamView
			team={data}
			now={now}
			back={back}
			isStopping={stopTeam.isPending}
			onStop={confirmStop}
			onStopTask={(taskId) => stopTask.mutate(taskId)}
			onAnswer={(taskId, message) =>
				answerTask.mutateAsync({ taskId, message })
			}
			onOpenLead={lead ? () => openAgent(lead) : undefined}
			onOpenWorker={({ workspaceId, terminalId, chatSessionId }) => {
				if (workspaceId) openAgent({ workspaceId, terminalId, chatSessionId });
			}}
			onOpenRun={(runId) =>
				void navigate({ to: "/training/$runId", params: { runId } })
			}
		/>
	);
}
