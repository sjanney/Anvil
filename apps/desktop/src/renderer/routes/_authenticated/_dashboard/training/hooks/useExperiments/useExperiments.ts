import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

const POLL_MS = 10_000;

export function useExperiments() {
	const { activeHostUrl, client } = useAnvilHost();
	return useQuery({
		queryKey: ["anvil-training", activeHostUrl, "experiments"],
		queryFn: () =>
			client?.anvilRuns.experiments.list.query({}) ?? Promise.resolve([]),
		enabled: !!client,
		refetchInterval: (query) =>
			query.state.status === "error" ? false : POLL_MS,
		retry: false,
	});
}
