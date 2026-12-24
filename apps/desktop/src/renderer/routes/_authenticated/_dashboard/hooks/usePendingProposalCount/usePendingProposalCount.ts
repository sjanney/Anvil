import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

const POLL_MS = 10_000;

/** Run plans that wait for a person. Shares its data with the runs list. */
export function usePendingProposalCount() {
	const { activeHostUrl, client } = useAnvilHost();
	const proposals = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "proposals"],
		queryFn: () => client?.anvilRuns.proposals.query() ?? Promise.resolve([]),
		enabled: !!client,
		refetchInterval: POLL_MS,
		retry: false,
	});
	return proposals.data?.length ?? 0;
}
