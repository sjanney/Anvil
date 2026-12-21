import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

const ACTIVE_POLL_MS = 2000;

export function useAnvilRun(runId: string | null) {
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const runsKey = ["anvil-training", activeHostUrl];
	const run = useQuery({
		queryKey: [...runsKey, "run", runId],
		queryFn: () =>
			client && runId ? client.anvilRuns.get.query({ id: runId }) : null,
		enabled: !!client && !!runId,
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
			client && runId
				? client.anvilRuns.cancel.mutate({ id: runId })
				: Promise.resolve(null),
		onSuccess: () => cache.invalidateQueries({ queryKey: runsKey }),
	});
	return { run: run.data ?? null, isLoading: run.isPending, cancel };
}
