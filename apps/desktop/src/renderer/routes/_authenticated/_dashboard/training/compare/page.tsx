import { Trans } from "@lingui/react/macro";
import { useQueries, useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useNow } from "renderer/hooks/useNow";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { StateScreenShell } from "renderer/routes/_authenticated/_dashboard/components/StateScreenShell";
import { useRunPlace } from "renderer/routes/_authenticated/_dashboard/hooks/useRunPlace";
import { RunAgentToggle } from "../components/RunAgentToggle";
import { useRunAgent } from "../providers/RunAgentProvider";
import { compareRunsPrompt } from "../utils/runPrompts";
import { AnswerDifferences } from "./components/AnswerDifferences";
import { RunComparisonView } from "./components/RunComparisonView";

const CLOCK_TICK_MS = 30_000;
const ACTIVE_POLL_MS = 3000;

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/compare/",
)({
	component: ComparePage,
	validateSearch: (search: Record<string, unknown>): { runs: string } => ({
		runs: typeof search.runs === "string" ? search.runs : "",
	}),
});

function ComparePage() {
	const navigate = useNavigate();
	const { runs: runsParam } = Route.useSearch();
	const runIds = [...new Set(runsParam.split(",").filter(Boolean))];
	const { activeHostUrl, client } = useAnvilHost();
	const agent = useRunAgent();
	const now = useNow(CLOCK_TICK_MS);
	const results = useQueries({
		queries: runIds.map((id) => ({
			queryKey: ["anvil-training", activeHostUrl, "run", id],
			queryFn: () => (client ? client.anvilRuns.get.query({ id }) : null),
			enabled: !!client,
			retry: false,
			refetchInterval: (query: {
				state: { data?: { status: string } | null };
			}) => {
				const status = query.state.data?.status;
				return status === "queued" ||
					status === "running" ||
					status === "canceling"
					? ACTIVE_POLL_MS
					: false;
			},
		})),
	});
	const projects = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "projects"],
		queryFn: () => client?.project.list.query() ?? Promise.resolve([]),
		enabled: !!client,
	});
	const runs = results
		.map((result) => result.data)
		.filter((run) => run != null);
	const { placeNameOf } = useRunPlace(runs);
	const settled = results.every((result) => !result.isPending);

	if (runs.length < 2) {
		return (
			<StateScreenShell>
				{settled && (
					<div className="flex h-full items-center justify-center text-muted-foreground text-sm">
						<Trans>Select two or more runs on this machine to compare.</Trans>
					</div>
				)}
			</StateScreenShell>
		);
	}

	return (
		<RunComparisonView
			runs={runs}
			placeNameOf={placeNameOf}
			projectNames={
				new Map((projects.data ?? []).map(({ id, name }) => [id, name]))
			}
			now={now.getTime()}
			isAskingAgent={agent.isStarting}
			agentToggle={<RunAgentToggle />}
			onBack={() => navigate({ to: "/training" })}
			onOpenRun={(runId) =>
				navigate({ to: "/training/$runId", params: { runId } })
			}
			onAskAgent={() => agent.ask(compareRunsPrompt(runs))}
		>
			<AnswerDifferences key={runs.map(({ id }) => id).join()} runs={runs} />
		</RunComparisonView>
	);
}
