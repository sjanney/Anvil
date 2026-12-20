import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCreateAgentSession } from "renderer/hooks/useCreateAgentSession";
import { useNow } from "renderer/hooks/useNow";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { StateScreenShell } from "renderer/routes/_authenticated/_dashboard/components/StateScreenShell";
import { useAnvilRun } from "renderer/routes/_authenticated/_dashboard/hooks/useAnvilRun";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { RunRecordView } from "./components/RunRecordView";

const CLOCK_TICK_MS = 1000;

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/$runId/",
)({
	component: RunPage,
});

function askAboutRun(run: {
	id: string;
	spec: { name: string };
	status: string;
}) {
	const read = `Read it with \`anvil run get ${run.id}\` and \`anvil run logs ${run.id}\`.`;
	return run.status === "failed"
		? `Anvil training run ${run.id} ("${run.spec.name}") failed. ${read} Find out why, fix the cause in the code or the run spec, and launch it again with \`anvil run launch\` when I agree.`
		: `Look at Anvil training run ${run.id} ("${run.spec.name}"). ${read} Tell me how it is going and what you would change for the next run.`;
}

function RunPage() {
	const { runId } = Route.useParams();
	const navigate = useNavigate();
	const { activeHostUrl } = useLocalHostService();
	const { run, cancel, isLoading } = useAnvilRun(runId);
	const { createSession, isPending: isAskingAgent } = useCreateAgentSession();
	const projects = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "projects"],
		queryFn: () =>
			activeHostUrl
				? getHostServiceClientByUrl(activeHostUrl).project.list.query()
				: [],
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
			now={now.getTime()}
			isCanceling={cancel.isPending}
			isAskingAgent={isAskingAgent}
			onBack={() => navigate({ to: "/training" })}
			onCancel={() => cancel.mutate()}
			onAskAgent={() =>
				void createSession(askAboutRun(run), { preferChat: true })
			}
		/>
	);
}
