import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

const SIZES_POLL_MS = 60_000;

/** The disk space of each run. Anvil reads every folder for this, so only ask when it is shown. */
export function useRunSizes(enabled: boolean) {
	const { activeHostUrl, client } = useAnvilHost();
	const { data } = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "run-sizes"],
		queryFn: () => client?.anvilRuns.runSizes.query() ?? Promise.resolve([]),
		enabled: enabled && !!client,
		staleTime: SIZES_POLL_MS,
		refetchInterval: SIZES_POLL_MS,
		retry: false,
	});
	return new Map(data?.map(({ id, bytes }) => [id, bytes]));
}
