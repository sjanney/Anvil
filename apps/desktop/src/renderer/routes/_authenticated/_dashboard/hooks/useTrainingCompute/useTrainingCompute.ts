import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { livePoll } from "../../utils/livePoll";

const POLL_MS = 5000;

/** This machine's training hardware, queue and limits. */
export function useTrainingCompute({
	enabled = true,
	live = false,
}: {
	enabled?: boolean;
	live?: boolean;
} = {}) {
	const { activeHostUrl, client } = useAnvilHost();
	return useQuery({
		queryKey: ["anvil-training", activeHostUrl, "compute"],
		queryFn: () => client?.anvilRuns.compute.query() ?? Promise.resolve(null),
		enabled: enabled && !!client,
		refetchInterval: live && livePoll(POLL_MS),
		retry: false,
	});
}
