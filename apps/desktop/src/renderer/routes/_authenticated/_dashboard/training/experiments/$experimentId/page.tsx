import { Trans } from "@lingui/react/macro";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { StateScreenShell } from "renderer/routes/_authenticated/_dashboard/components/StateScreenShell";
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
	const { experiment, stop } = useExperiment(experimentId);
	const agent = useRunAgent();
	const curves = useRunCurves(
		experiment.data?.results.candidates.flatMap(({ runIds }) =>
			runIds.slice(0, 1),
		) ?? [],
	);
	const { data } = experiment;

	if (!data) {
		return (
			<StateScreenShell>
				{!experiment.isPending && (
					<div className="flex h-full items-center justify-center text-muted-foreground text-sm">
						<Trans>This experiment is not on this machine.</Trans>
					</div>
				)}
			</StateScreenShell>
		);
	}
	return (
		<ExperimentRecordView
			experiment={data}
			curves={curves}
			isStopping={stop.isPending}
			isAskingAgent={agent.isStarting}
			agentToggle={<RunAgentToggle />}
			onBack={() => navigate({ to: "/training/experiments" })}
			onStop={() => stop.mutate()}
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
	);
}
