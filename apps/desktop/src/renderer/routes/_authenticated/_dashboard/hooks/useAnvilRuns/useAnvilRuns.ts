import { useQueries } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { isActiveRun } from "renderer/routes/_authenticated/_dashboard/training/utils/isActiveRun";

const ACTIVE_POLL_MS = 3000;

/** The runs that this machine has, in the order of `ids`. Active runs stay current. */
export function useAnvilRuns(ids: readonly string[]) {
	const { activeHostUrl, client } = useAnvilHost();
	const results = useQueries({
		queries: ids.map((id) => ({
			queryKey: ["anvil-training", activeHostUrl, "run", id],
			queryFn: () => client?.anvilRuns.get.query({ id }) ?? null,
			enabled: !!client,
			retry: false,
			refetchInterval: (query: {
				state: { data?: { status: string } | null };
			}) => (isActiveRun(query.state.data) ? ACTIVE_POLL_MS : false),
		})),
	});
	return {
		runs: results.map(({ data }) => data).filter((run) => run != null),
		isLoading: results.some(({ isPending }) => isPending),
	};
}
