import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@superset/ui/tabs";
import { useState } from "react";
import { LuMaximize2, LuX } from "react-icons/lu";
import { PageHeader } from "renderer/routes/_authenticated/_dashboard/components/PageHeader";
import { useWindowChromeEnabled } from "renderer/routes/_authenticated/_dashboard/components/WindowChromeScope";
import { PANE_TAB } from "../../../../../../../constants";
import type { TeamTask } from "../../../../../../types";
import { TaskDetails } from "./components/TaskDetails";
import { WorkerSession } from "./components/WorkerSession";

const ENDED = ["done", "failed", "canceled"];
/** A closed terminal has nothing to show. A chat keeps its messages. */
const HAS_TERMINAL = ["running", "blocked", "done"];

/** One task: the live session of its worker, and what the task is. */
export function WorkerPane({
	task,
	tasks,
	onClose,
	onOpenWorkspace,
	onOpenRun,
}: {
	task: TeamTask;
	/** All tasks of the team. */
	tasks: TeamTask[];
	onClose: () => void;
	onOpenWorkspace: (worker: {
		workspaceId: string;
		terminalId: string;
		chatSessionId: string | null;
	}) => void;
	onOpenRun: (id: string) => void;
}) {
	const { t } = useLingui();
	const isAlone = useWindowChromeEnabled();
	// A worker that ends while you read it does not change the tab.
	const [tab, setTab] = useState(
		ENDED.includes(task.status) ? "task" : "worker",
	);
	const { title, workspaceId, terminalId, chatSessionId } = task;
	const worker =
		workspaceId && terminalId
			? { workspaceId, terminalId, chatSessionId }
			: null;
	const session =
		worker && (chatSessionId || HAS_TERMINAL.includes(task.status))
			? worker
			: null;
	const details = (
		<TaskDetails task={task} tasks={tasks} onOpenRun={onOpenRun} />
	);
	return (
		<aside
			aria-label={title}
			className="flex h-full min-w-0 flex-1 flex-col bg-background"
		>
			<PageHeader
				reservesWindowControls={isAlone}
				className="border-border border-b"
				contentClassName="gap-1 pr-2 pl-3.5"
			>
				<h2 className="min-w-0 flex-1 truncate font-medium text-[13px]">
					{title}
				</h2>
				{worker && (
					<Button
						variant="ghost"
						size="icon-xs"
						aria-label={t({ message: "Open workspace" })}
						title={t({ message: "Open workspace" })}
						className="text-muted-foreground"
						onClick={() => onOpenWorkspace(worker)}
					>
						<LuMaximize2 aria-hidden className="size-3.5" />
					</Button>
				)}
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label={t({ message: "Close" })}
					className="text-muted-foreground"
					onClick={onClose}
				>
					<LuX aria-hidden className="size-4" />
				</Button>
			</PageHeader>
			{session ? (
				<Tabs
					value={tab}
					onValueChange={setTab}
					className="min-h-0 flex-1 gap-0"
				>
					<TabsList className="h-9 w-full shrink-0 justify-start gap-0 rounded-none border-border border-b bg-transparent px-1 py-0">
						<TabsTrigger value="worker" className={PANE_TAB}>
							<Trans context="agent team">Worker</Trans>
						</TabsTrigger>
						<TabsTrigger value="task" className={PANE_TAB}>
							<Trans>Task</Trans>
						</TabsTrigger>
					</TabsList>
					<div className="relative flex min-h-0 flex-1 flex-col">
						{tab === "worker" ? (
							<WorkerSession key={session.terminalId} {...session} />
						) : (
							details
						)}
					</div>
				</Tabs>
			) : (
				details
			)}
		</aside>
	);
}
