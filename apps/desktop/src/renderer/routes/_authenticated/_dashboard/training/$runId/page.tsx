import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { alert } from "@superset/ui/atoms/Alert";
import { toast } from "@superset/ui/sonner";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useNow } from "renderer/hooks/useNow";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { DiskLimitButton } from "renderer/routes/_authenticated/_dashboard/components/DiskLimitButton";
import { StateScreenShell } from "renderer/routes/_authenticated/_dashboard/components/StateScreenShell";
import { useAnvilRun } from "renderer/routes/_authenticated/_dashboard/hooks/useAnvilRun";
import { useRunPlace } from "renderer/routes/_authenticated/_dashboard/hooks/useRunPlace";
import { useRunWaits } from "renderer/routes/_authenticated/_dashboard/hooks/useRunWaits";
import { runCost } from "renderer/routes/_authenticated/_dashboard/utils/runCost";
import { RetryNote } from "../components/RetryNote";
import { RunAgentToggle } from "../components/RunAgentToggle";
import { useDeleteRun } from "../hooks/useDeleteRun";
import { useRunHistory } from "../hooks/useRunHistory";
import { useRunAgent } from "../providers/RunAgentProvider";
import { hasRepeat, previousBest } from "../utils/runMetrics";
import { fixRunPrompt, reviewRunPrompt } from "../utils/runPrompts";
import { EvalAnswers } from "./components/EvalAnswers";
import { ExportResultDialog } from "./components/ExportResultDialog";
import { PaidRelaunchDialog } from "./components/PaidRelaunchDialog";
import { RunCode } from "./components/RunCode";
import { RunLabelsDialog } from "./components/RunLabelsDialog";
import { RunRecordView } from "./components/RunRecordView";
import { UploadResultDialog } from "./components/UploadResultDialog";
import { useCreateBranch } from "./hooks/useCreateBranch";
import { useExportResult } from "./hooks/useExportResult";
import { useKeepCheckpoint } from "./hooks/useKeepCheckpoint";
import { usePaidRelaunch } from "./hooks/usePaidRelaunch";
import { useRelaunchRun } from "./hooks/useRelaunchRun";
import { useRunLabels } from "./hooks/useRunLabels";
import { useRunNotes } from "./hooks/useRunNotes";
import { useUploadResult } from "./hooks/useUploadResult";

const CLOCK_TICK_MS = 1000;

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/$runId/",
)({
	validateSearch: (search: Record<string, unknown>): { newRun?: true } => ({
		newRun: search.newRun === true ? true : undefined,
	}),
	component: RunPage,
});

function RunPage() {
	const { t } = useLingui();
	const { runId } = Route.useParams();
	const navigate = useNavigate();
	const { activeHostUrl, client } = useAnvilHost();
	const { run, cancel, isMissing, loadError, isRetrying } = useAnvilRun(runId);
	const relaunch = useRelaunchRun(runId);
	const paidRelaunch = usePaidRelaunch(run, relaunch.mutate);
	const history = useRunHistory();
	const { placeNameOf, charges } = useRunPlace(run ? [run] : [], {
		live: true,
	});
	const waits = useRunWaits(run?.status === "queued");
	const remove = useDeleteRun();
	const keepCheckpoint = useKeepCheckpoint(runId);
	const createBranch = useCreateBranch(runId, run?.projectId);
	const openFolder = electronTrpc.external.openFolderInFinder.useMutation({
		onError: (error) => toast.error(errorMessage(error)),
	});
	const exportResult = useExportResult(runId, (folder) =>
		openFolder.mutate(folder),
	);
	const upload = useUploadResult(runId);
	const notes = useRunNotes(runId);
	const labels = useRunLabels(runId);
	const [isEditingLabels, setEditingLabels] = useState(false);
	const agent = useRunAgent();
	const projects = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "projects"],
		queryFn: () => client?.project.list.query() ?? [],
		enabled: !!activeHostUrl,
	});
	const answers = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "answers", runId, run?.status],
		queryFn: () => client?.anvilRuns.answers.query({ id: runId }) ?? [],
		enabled:
			!!client &&
			run?.configuration?.recipe === "evaluation" &&
			run.finishedAt !== null,
	});
	const active =
		run?.status === "queued" ||
		run?.status === "running" ||
		run?.status === "canceling";
	const now = useNow(CLOCK_TICK_MS, active);

	if (!run) {
		return (
			<StateScreenShell>
				{isMissing ? (
					<div className="flex h-full items-center justify-center text-muted-foreground text-sm">
						<Trans>This training run is not on this machine.</Trans>
					</div>
				) : (
					loadError != null && (
						<div className="flex h-full flex-col items-center justify-center gap-1 text-muted-foreground text-sm">
							<Trans>Couldn't load this run</Trans>
							<RetryNote />
						</div>
					)
				)}
			</StateScreenShell>
		);
	}

	const comparable = { ...run, metrics: run.artifacts.metrics };
	const confirmDelete = (checkpoint?: string) =>
		alert({
			title: checkpoint ? t`Delete this checkpoint?` : t`Delete this run?`,
			description: checkpoint
				? t`${checkpoint} will be removed from this machine. You cannot undo this.`
				: t`${run.spec.name}, its metrics, logs and checkpoints will be removed from this machine. You cannot undo this.`,
			actions: [
				{ label: t`Cancel`, variant: "outline", onClick: () => {} },
				{
					label: t`Delete`,
					variant: "destructive",
					onClick: () =>
						remove.mutate(
							{ id: run.id, checkpoint },
							{
								onSuccess: () => {
									if (!checkpoint) void navigate({ to: "/training" });
								},
							},
						),
				},
			],
		});

	const confirmGiveUp = () =>
		alert({
			title: t`Stop waiting for this machine?`,
			description: t`Anvil marks the run canceled. The training can still run on that machine.`,
			actions: [
				{ label: t`Keep waiting`, variant: "outline", onClick: () => {} },
				{
					label: t`Stop waiting`,
					variant: "destructive",
					onClick: () => cancel.mutate(),
				},
			],
		});

	return (
		<RunRecordView
			run={run}
			placeName={placeNameOf(run)}
			cost={runCost(run, charges, now.getTime())}
			wait={waits.get(runId)}
			waitAction={<DiskLimitButton />}
			labels={{
				isPinned: !!run.pinnedAt,
				isArchived: !!run.archivedAt,
				onEdit: () => setEditingLabels(true),
				onPin: (pinned) => labels.mutate({ pinned }),
				onArchive: (archived) => labels.mutate({ archived }),
			}}
			onDelete={confirmDelete}
			onKeep={(name, keep) => keepCheckpoint.mutate({ name, keep })}
			onCreateBranch={() => createBranch.mutate()}
			onExport={exportResult.open}
			onUpload={upload.open}
			onOpenFolder={(checkpoint) => {
				const isFolder = run.progress?.checkpoints.some(
					({ name, format }) =>
						name === checkpoint && format !== "tiny-text" && format !== null,
				);
				openFolder.mutate(
					checkpoint
						? [
								run.artifacts.path,
								"checkpoints",
								...(isFolder ? [checkpoint] : []),
							].join("/")
						: run.artifacts.path,
				);
			}}
			projectName={
				projects.data?.find((project) => project.id === run.projectId)?.name ??
				null
			}
			previousBests={Object.fromEntries(
				Object.keys(run.artifacts.metrics ?? {}).map((key) => [
					key,
					previousBest(comparable, history, key),
				]),
			)}
			isRepeated={hasRepeat(comparable, history)}
			now={now.getTime()}
			isCanceling={cancel.isPending}
			isRetrying={isRetrying}
			isRelaunching={relaunch.isPending}
			isAskingAgent={agent.isStarting}
			isSavingNote={notes.isPending}
			onSaveNote={(key, text) => notes.mutateAsync({ [key]: text })}
			code={<RunCode key={run.id} run={run} />}
			agentToggle={<RunAgentToggle />}
			onBack={() => navigate({ to: "/training" })}
			onCancel={() => cancel.mutate()}
			onRelaunch={paidRelaunch.relaunch}
			onChange={() =>
				void navigate({
					to: "/training/$runId",
					params: { runId },
					search: { newRun: true },
				})
			}
			onGiveUp={confirmGiveUp}
			onAskAgent={() =>
				agent.ask(
					run.status === "failed" ? fixRunPrompt(run) : reviewRunPrompt(run),
				)
			}
		>
			{!!answers.data?.length && <EvalAnswers answers={answers.data} />}
			{isEditingLabels && (
				<RunLabelsDialog
					name={run.spec.name}
					tags={run.tags ?? []}
					isSaving={labels.isPending}
					onClose={() => setEditingLabels(false)}
					onSave={(changes) =>
						labels.mutate(changes, {
							onSuccess: () => setEditingLabels(false),
						})
					}
				/>
			)}
			{upload.dialog && (
				<UploadResultDialog runName={run.spec.name} {...upload.dialog} />
			)}
			{exportResult.dialog && (
				<ExportResultDialog runName={run.spec.name} {...exportResult.dialog} />
			)}
			{paidRelaunch.dialog && <PaidRelaunchDialog {...paidRelaunch.dialog} />}
		</RunRecordView>
	);
}
