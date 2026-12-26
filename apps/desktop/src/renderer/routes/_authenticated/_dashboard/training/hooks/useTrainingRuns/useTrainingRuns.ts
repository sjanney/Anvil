import { useLingui } from "@lingui/react/macro";
import {
	keepPreviousData,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useLoadState } from "../../../hooks/useLoadState";
import type { LaunchInput } from "../../components/NewRunDialog";
import { clearDrafts } from "../useDraftState";

const LIST_POLL_MS = 3000;

export const RUNS_PAGE = 100;

export function useTrainingRuns(
	loadCompute = false,
	loadProposals = false,
	limit = RUNS_PAGE,
) {
	const { t } = useLingui();
	const { activeHostUrl, client, isOffline } = useAnvilHost();
	const cache = useQueryClient();
	const runsKey = ["anvil-training", activeHostUrl];
	const runs = useQuery({
		// The first page shares its key with the run watcher.
		queryKey:
			limit === RUNS_PAGE ? [...runsKey, "list"] : [...runsKey, "list", limit],
		queryFn: () =>
			client?.anvilRuns.list.query({ limit, withPinned: true }) ??
			Promise.resolve([]),
		placeholderData: keepPreviousData,
		enabled: !!client,
		retry: false,
		refetchInterval: LIST_POLL_MS,
	});
	const load = useLoadState(runs, activeHostUrl ?? "", isOffline);
	const projects = useQuery({
		queryKey: [...runsKey, "projects"],
		queryFn: () => client?.project.list.query() ?? Promise.resolve([]),
		enabled: !!client,
		placeholderData: keepPreviousData,
	});
	const proposals = useQuery({
		queryKey: [...runsKey, "proposals"],
		queryFn: () => client?.anvilRuns.proposals.query() ?? Promise.resolve([]),
		enabled: !!client && loadProposals,
		placeholderData: keepPreviousData,
		refetchInterval: LIST_POLL_MS,
		retry: false,
	});
	const compute = useQuery({
		queryKey: [...runsKey, "compute"],
		queryFn: () => client?.anvilRuns.compute.query() ?? Promise.resolve(null),
		enabled: !!client && loadCompute,
		retry: false,
	});
	const launch = useMutation({
		mutationFn: (input: LaunchInput) => {
			if (!client) throw new Error(t`The host service is not running`);
			const id = crypto.randomUUID();
			if ("run" in input)
				return client.anvilRuns.launchGuided.mutate({ id, ...input });
			return client.anvilRuns.launch.mutate({ id, ...input });
		},
		onSuccess: () => {
			// The run started, so what was typed for it is done with.
			clearDrafts("newRun.");
			// Not awaited: the prices of a provider come from the network.
			void cache.invalidateQueries({ queryKey: runsKey });
		},
	});
	return {
		runs: runs.data ?? [],
		proposals: proposals.data ?? [],
		compute: compute.data,
		computeUnavailable: compute.isError,
		projects: (projects.data ?? []).map(({ id, name }) => ({ id, name })),
		refreshProjects: () => void projects.refetch(),
		isLoading: runs.data === undefined && !load.loadError,
		/** Set when the list never loaded. */
		error: load.loadError,
		/** The list on screen is old, and Anvil is asking again. */
		isRetrying: load.isRetrying,
		hasProposalsLoaded: proposals.data !== undefined || proposals.isError,
		refetch: () => void runs.refetch(),
		launch,
	};
}
