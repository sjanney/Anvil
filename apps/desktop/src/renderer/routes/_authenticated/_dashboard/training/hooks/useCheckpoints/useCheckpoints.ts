import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

/** The checkpoints of finished runs that Anvil can open. */
export function useCheckpoints() {
	const { activeHostUrl, client } = useAnvilHost();
	return useQuery({
		queryKey: ["anvil-training", activeHostUrl, "checkpoints"],
		queryFn: () => client?.anvilRuns.checkpoints.query() ?? [],
		enabled: !!client,
		retry: false,
	});
}
