import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

const POLL_MS = 5000;
const BYTES_PER_GIB = 1024 ** 3;
const BYTES_PER_GB = 1e9;

/** The free disk space in GB that queued runs wait for. Null when the disk does not hold them back. */
export function useNeededDiskSpace(isQueued: boolean): number | null {
	const { activeHostUrl, client } = useAnvilHost();
	const { data } = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "compute"],
		queryFn: () => client?.anvilRuns.compute.query() ?? null,
		enabled: isQueued && !!client,
		refetchInterval: POLL_MS,
		retry: false,
	});
	return isQueued && data?.queue.blocked === "disk_low"
		? (data.limits.minFreeDiskGiB * BYTES_PER_GIB) / BYTES_PER_GB
		: null;
}
