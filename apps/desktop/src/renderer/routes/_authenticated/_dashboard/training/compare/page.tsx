import { Trans } from "@lingui/react/macro";
import { useQueries, useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCreateAgentSession } from "renderer/hooks/useCreateAgentSession";
import { useNow } from "renderer/hooks/useNow";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { StateScreenShell } from "renderer/routes/_authenticated/_dashboard/components/StateScreenShell";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import type { RunRecord } from "../types";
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
	const { activeHostUrl } = useLocalHostService();
	const client = activeHostUrl
		? getHostServiceClientByUrl(activeHostUrl)
		: null;
	const { createSession, isPending: isAskingAgent } = useCreateAgentSession();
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
		.filter((run): run is RunRecord => !!run);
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

	const prompt = `Compare these Anvil training runs: ${runs
		.map((run) => `${run.id} ("${run.spec.name}")`)
		.join(
			", ",
		)}. Read each with \`anvil run get <id>\` and \`anvil run logs <id>\`. Tell me which one is better and why, and what to try next.`;

	return (
		<RunComparisonView
			runs={runs}
			projectNames={
				new Map((projects.data ?? []).map(({ id, name }) => [id, name]))
			}
			now={now.getTime()}
			isAskingAgent={isAskingAgent}
			onBack={() => navigate({ to: "/training" })}
			onOpenRun={(runId) =>
				navigate({ to: "/training/$runId", params: { runId } })
			}
			onAskAgent={() => void createSession(prompt, { preferChat: true })}
		/>
	);
}
