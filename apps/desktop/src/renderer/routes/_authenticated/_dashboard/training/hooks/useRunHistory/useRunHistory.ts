import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

/** The run list as `AnvilRunWatcher` keeps it, for views that place one run among the others. */
export function useRunHistory() {
	const { activeHostUrl, client } = useAnvilHost();
	const runs = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "list"],
		queryFn: () => client?.anvilRuns.list.query() ?? Promise.resolve([]),
		enabled: !!client,
		retry: false,
	});
	return runs.data ?? [];
}
