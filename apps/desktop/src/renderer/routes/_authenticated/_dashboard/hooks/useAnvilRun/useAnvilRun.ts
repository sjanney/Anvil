import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";

const ACTIVE_POLL_MS = 2000;

export function useAnvilRun(runId: string) {
	const { activeHostUrl } = useLocalHostService();
	const client = activeHostUrl
		? getHostServiceClientByUrl(activeHostUrl)
		: null;
	const cache = useQueryClient();
	const runsKey = ["anvil-training", activeHostUrl];
	const run = useQuery({
		queryKey: [...runsKey, "run", runId],
		queryFn: () => (client ? client.anvilRuns.get.query({ id: runId }) : null),
		enabled: !!client,
		retry: false,
		refetchInterval: (query) => {
			const status = query.state.data?.status;
			return status === "queued" ||
				status === "running" ||
				status === "canceling"
				? ACTIVE_POLL_MS
				: false;
		},
	});
	const cancel = useMutation({
		mutationFn: () =>
			client?.anvilRuns.cancel.mutate({ id: runId }) ?? Promise.resolve(null),
		onSuccess: () => cache.invalidateQueries({ queryKey: runsKey }),
	});
	return { run: run.data ?? null, isLoading: run.isPending, cancel };
}
