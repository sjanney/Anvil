import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

const POLL_MS = 5000;

export function useTeams() {
	const { activeHostUrl, client } = useAnvilHost();
	return useQuery({
		queryKey: ["anvil-teams", activeHostUrl, "list"],
		queryFn: () => client?.anvilTeams.list.query() ?? Promise.resolve([]),
		enabled: !!client,
		refetchInterval: POLL_MS,
		retry: false,
	});
}
