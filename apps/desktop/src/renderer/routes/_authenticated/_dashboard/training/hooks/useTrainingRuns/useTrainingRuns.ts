import type { GuidedRun, RunSpec } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import {
	keepPreviousData,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

const LIST_POLL_MS = 3000;

export const RUNS_PAGE = 100;

export function useTrainingRuns(
	loadCompute = false,
	loadProposals = false,
	limit = RUNS_PAGE,
) {
	const { t } = useLingui();
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const runsKey = ["anvil-training", activeHostUrl];
	const runs = useQuery({
		// The first page shares its key with the run watcher.
		queryKey:
			limit === RUNS_PAGE ? [...runsKey, "list"] : [...runsKey, "list", limit],
		queryFn: () =>
			client?.anvilRuns.list.query({ limit }) ?? Promise.resolve([]),
		placeholderData: keepPreviousData,
		enabled: !!client,
		retry: false,
		refetchInterval: (query) =>
			query.state.status === "error" ? false : LIST_POLL_MS,
	});
	const projects = useQuery({
		queryKey: [...runsKey, "projects"],
		queryFn: () => client?.project.list.query() ?? Promise.resolve([]),
		enabled: !!client,
	});
	const proposals = useQuery({
		queryKey: [...runsKey, "proposals"],
		queryFn: () => client?.anvilRuns.proposals.query() ?? Promise.resolve([]),
		enabled: !!client && loadProposals,
		refetchInterval: (query) =>
			query.state.status === "error" ? false : LIST_POLL_MS,
		retry: false,
	});
	const compute = useQuery({
		queryKey: [...runsKey, "compute"],
		queryFn: () => client?.anvilRuns.compute.query() ?? Promise.resolve(null),
		enabled: !!client && loadCompute,
		retry: false,
	});
	const launch = useMutation({
		mutationFn: (
			input: { projectId: string } & ({ spec: RunSpec } | { run: GuidedRun }),
		) => {
			if (!client) throw new Error(t`The host service is not running`);
			const id = crypto.randomUUID();
			if ("run" in input)
				return client.anvilRuns.launchGuided.mutate({ id, ...input });
			return client.anvilRuns.launch.mutate({ id, ...input });
		},
		onSuccess: () => cache.invalidateQueries({ queryKey: runsKey }),
	});
	return {
		runs: runs.data ?? [],
		proposals: proposals.data ?? [],
		compute: compute.data,
		computeUnavailable: compute.isError,
		projects: (projects.data ?? []).map(({ id, name }) => ({ id, name })),
		refreshProjects: () => void projects.refetch(),
		isLoading: !client || runs.isPending,
		error: runs.error,
		refetch: () => void runs.refetch(),
		launch,
	};
}
