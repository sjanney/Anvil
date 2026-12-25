import { Trans } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { StateScreenShell } from "renderer/routes/_authenticated/_dashboard/components/StateScreenShell";
import { RetryNote } from "../../components/RetryNote";
import { RunAgentToggle } from "../../components/RunAgentToggle";
import { useExperiment } from "../../hooks/useExperiment";
import { useRunCurves } from "../../hooks/useRunCurves";
import { useRunAgent } from "../../providers/RunAgentProvider";
import { repeatSeedsPrompt, runExperimentPrompt } from "../../utils/runPrompts";
import { ExperimentRecordView } from "./components/ExperimentRecordView";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/experiments/$experimentId/",
)({
	component: ExperimentPage,
});

function ExperimentPage() {
	const { experimentId } = Route.useParams();
	const navigate = useNavigate();
	const { experiment, stop, saveReport, isMissing, loadError, isRetrying } =
		useExperiment(experimentId);
	const openFolder = electronTrpc.external.openFolderInFinder.useMutation({
		onError: (error) => toast.error(errorMessage(error)),
	});
	const agent = useRunAgent();
	const curves = useRunCurves(
		experiment.data?.results.candidates.flatMap(({ runIds }) =>
			runIds.slice(0, 1),
		) ?? [],
	);
	const { data } = experiment;

	if (!data || isMissing) {
		return (
			<StateScreenShell>
				{isMissing ? (
					<div className="flex h-full items-center justify-center text-muted-foreground text-sm">
						<Trans>This experiment is not on this machine.</Trans>
					</div>
				) : (
					loadError != null && (
						<div className="flex h-full flex-col items-center justify-center gap-1 text-muted-foreground text-sm">
							<Trans>Couldn't load this experiment</Trans>
							<RetryNote />
						</div>
					)
				)}
			</StateScreenShell>
		);
	}
	return (
		<div className="flex min-h-0 min-w-0 flex-1 flex-col">
			{isRetrying && <RetryNote className="px-4 pt-2" />}
			<ExperimentRecordView
				experiment={data}
				curves={curves}
				isStopping={stop.isPending}
				isAskingAgent={agent.isStarting}
				agentToggle={<RunAgentToggle />}
				onBack={() => navigate({ to: "/training/experiments" })}
				onStop={() => stop.mutate()}
				isSavingReport={saveReport.isPending}
				onSaveReport={() =>
					saveReport.mutate(undefined, {
						onSuccess: (saved) => {
							const path = saved?.path;
							if (path) openFolder.mutate(path.slice(0, path.lastIndexOf("/")));
						},
					})
				}
				onAskAgent={() => agent.ask(runExperimentPrompt(data))}
				onRepeatSeeds={() => agent.ask(repeatSeedsPrompt(data))}
				onOpenRun={(runId) =>
					navigate({ to: "/training/$runId", params: { runId } })
				}
				onCompare={(runIds) =>
					navigate({
						to: "/training/compare",
						search: { runs: runIds.join(",") },
					})
				}
			/>
		</div>
	);
}
