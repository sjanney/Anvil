import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useLoadState } from "../../../../hooks/useLoadState";
import { livePoll } from "../../../../utils/livePoll";

const POLL_MS = 5000;

/** What each GPU of this machine did in the last minutes. */
export function useGpuHistory(minutes: number) {
	const { activeHostUrl, client, isOffline } = useAnvilHost();
	const history = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "gpu-history", minutes],
		queryFn: () =>
			client?.anvilRuns.gpuHistory.query({ minutes }) ?? Promise.resolve(null),
		enabled: !!client,
		placeholderData: keepPreviousData,
		refetchInterval: livePoll(POLL_MS),
		retry: false,
	});
	const key = `${activeHostUrl}/${minutes}`;
	const { loadError } = useLoadState(history, key, isOffline);
	return { data: history.data, error: loadError };
}
