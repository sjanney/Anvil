import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCreateAgentSession } from "renderer/hooks/useCreateAgentSession";
import { useNow } from "renderer/hooks/useNow";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { StateScreenShell } from "renderer/routes/_authenticated/_dashboard/components/StateScreenShell";
import { useAnvilRun } from "renderer/routes/_authenticated/_dashboard/hooks/useAnvilRun";
import { useRunHistory } from "../hooks/useRunHistory";
import { previousBest } from "../utils/runMetrics";
import { fixRunPrompt, reviewRunPrompt } from "../utils/runPrompts";
import { RunRecordView } from "./components/RunRecordView";
import { useRelaunchRun } from "./hooks/useRelaunchRun";

const CLOCK_TICK_MS = 1000;

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/$runId/",
)({
	component: RunPage,
});

function RunPage() {
	const { runId } = Route.useParams();
	const navigate = useNavigate();
	const { activeHostUrl, client } = useAnvilHost();
	const { run, cancel, isLoading } = useAnvilRun(runId);
	const relaunch = useRelaunchRun(runId);
	const history = useRunHistory();
	const { createSession, isPending: isAskingAgent } = useCreateAgentSession();
	const projects = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "projects"],
		queryFn: () => client?.project.list.query() ?? [],
		enabled: !!activeHostUrl,
	});
	const active =
		run?.status === "queued" ||
		run?.status === "running" ||
		run?.status === "canceling";
	const now = useNow(CLOCK_TICK_MS, active);

	if (!run) {
		return (
			<StateScreenShell>
				{!isLoading && (
					<div className="flex h-full items-center justify-center text-muted-foreground text-sm">
						<Trans>This training run is not on this machine.</Trans>
					</div>
				)}
			</StateScreenShell>
		);
	}

	return (
		<RunRecordView
			run={run}
			projectName={
				projects.data?.find((project) => project.id === run.projectId)?.name ??
				null
			}
			previousBest={previousBest(
				{ ...run, metrics: run.artifacts.metrics },
				history,
			)}
			now={now.getTime()}
			isCanceling={cancel.isPending}
			isRelaunching={relaunch.isPending}
			isAskingAgent={isAskingAgent}
			onBack={() => navigate({ to: "/training" })}
			onCancel={() => cancel.mutate()}
			onResume={() => relaunch.mutate("checkpoint")}
			onRunAgain={() => relaunch.mutate("start")}
			onAskAgent={() =>
				void createSession(
					run.status === "failed" ? fixRunPrompt(run) : reviewRunPrompt(run),
					{ preferChat: true },
				)
			}
		/>
	);
}
