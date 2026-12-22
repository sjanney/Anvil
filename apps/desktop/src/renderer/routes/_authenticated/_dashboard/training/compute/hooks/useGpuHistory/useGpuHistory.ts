import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

const POLL_MS = 5000;

/** What each GPU of this machine did in the last minutes. */
export function useGpuHistory(minutes: number) {
	const { activeHostUrl, client } = useAnvilHost();
	return useQuery({
		queryKey: ["anvil-training", activeHostUrl, "gpu-history", minutes],
		queryFn: () =>
			client?.anvilRuns.gpuHistory.query({ minutes }) ?? Promise.resolve(null),
		enabled: !!client,
		placeholderData: keepPreviousData,
		refetchInterval: (query) =>
			query.state.status === "error" ? false : POLL_MS,
		retry: false,
	});
}
