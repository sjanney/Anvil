import { Trans, useLingui } from "@lingui/react/macro";
import { alert } from "@superset/ui/atoms/Alert";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { StateScreenShell } from "renderer/routes/_authenticated/_dashboard/components/StateScreenShell";
import { WindowChromeScope } from "renderer/routes/_authenticated/_dashboard/components/WindowChromeScope";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { ResizablePanel } from "renderer/screens/main/components/ResizablePanel";
import {
	AGENT_PANE_WIDTH,
	useWorkbenchStore,
} from "../../../../../stores/workbenchStore";
import { useTeam } from "../../../../hooks/useTeam";
import { TeamView } from "../../../TeamView";
import { WorkerPane } from "./components/WorkerPane";

export function TeamPane({
	id,
	now,
	openTaskId,
	onOpenTask,
	showsTeam,
	showsWorker,
	workerWidth,
	back,
}: {
	id: string;
	now: number;
	openTaskId: string | undefined;
	/** Without a task it closes the open one. */
	onOpenTask: (taskId?: string) => void;
	showsTeam: boolean;
	showsWorker: boolean;
	workerWidth: number;
	back?: ReactNode;
}) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const setAgentWidth = useWorkbenchStore((state) => state.setAgentWidth);
	const { team, stopTeam, stopTask, continueTask } = useTeam(id);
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
	const openTask = data.tasks.find((task) => task.id === openTaskId);
	const workerPane = showsWorker && openTask && (
		<WorkerPane
			key={openTask.id}
			task={openTask}
			tasks={data.tasks}
			onClose={() => onOpenTask()}
			onOpenWorkspace={openAgent}
			onOpenRun={(runId) =>
				void navigate({ to: "/training/$runId", params: { runId } })
			}
		/>
	);
	if (workerPane && !showsTeam) return workerPane;
	return (
		<>
			<TeamView
				team={data}
				now={now}
				back={back}
				isStopping={stopTeam.isPending}
				openTaskId={openTask?.id}
				onOpenTask={onOpenTask}
				onStop={confirmStop}
				onStopTask={(taskId) => stopTask.mutate(taskId)}
				onContinueTask={(taskId, message) =>
					continueTask.mutateAsync({ taskId, message })
				}
				onOpenLead={lead ? () => openAgent(lead) : undefined}
			/>
			{workerPane && (
				<WindowChromeScope enabled={false}>
					<ResizablePanel
						width={workerWidth}
						onWidthChange={setAgentWidth}
						minWidth={AGENT_PANE_WIDTH.min}
						maxWidth={AGENT_PANE_WIDTH.max}
						handleSide="left"
						onDoubleClickHandle={() => setAgentWidth(AGENT_PANE_WIDTH.initial)}
					>
						{workerPane}
					</ResizablePanel>
				</WindowChromeScope>
			)}
		</>
	);
}
