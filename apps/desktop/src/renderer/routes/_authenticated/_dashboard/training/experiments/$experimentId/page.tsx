import { Trans } from "@lingui/react/macro";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCreateAgentSession } from "renderer/hooks/useCreateAgentSession";
import { StateScreenShell } from "renderer/routes/_authenticated/_dashboard/components/StateScreenShell";
import { useExperiment } from "../../hooks/useExperiment";
import { runExperimentPrompt } from "../../utils/runPrompts";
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
	const { createSession, isPending } = useCreateAgentSession();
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
			isStopping={stop.isPending}
			isAskingAgent={isPending}
			onBack={() => navigate({ to: "/training/experiments" })}
			onStop={() => stop.mutate()}
			onAskAgent={() =>
				void createSession(runExperimentPrompt(data), { preferChat: true })
			}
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
