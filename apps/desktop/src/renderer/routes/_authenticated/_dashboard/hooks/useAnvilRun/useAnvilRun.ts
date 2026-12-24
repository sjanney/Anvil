import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { isNotFound, useLoadState } from "../useLoadState";

const ACTIVE_POLL_MS = 2000;

export function useAnvilRun(runId: string | null) {
	const { activeHostUrl, client, isOffline } = useAnvilHost();
	const cache = useQueryClient();
	const runsKey = ["anvil-training", activeHostUrl];
	const run = useQuery({
		queryKey: [...runsKey, "run", runId],
		queryFn: () =>
			client && runId ? client.anvilRuns.get.query({ id: runId }) : null,
		enabled: !!client && !!runId,
		retry: false,
		placeholderData: (previous, query) =>
			query?.queryKey[3] === runId ? previous : undefined,
		refetchInterval: (query) => {
			const { data, error } = query.state;
			if (error) return isNotFound(error) ? false : ACTIVE_POLL_MS;
			const status = data?.status;
			return status === "queued" ||
				status === "running" ||
				status === "canceling"
				? ACTIVE_POLL_MS
				: false;
		},
	});
	const load = useLoadState(run, `${activeHostUrl}/${runId}`, isOffline);
	const isMissing =
		run.data === null || isNotFound(run.error ?? load.loadError);
	const cancel = useMutation({
		mutationFn: () =>
			client && runId
				? client.anvilRuns.cancel.mutate({ id: runId })
				: Promise.resolve(null),
		onSuccess: () => cache.invalidateQueries({ queryKey: runsKey }),
	});
	return {
		run: isMissing ? null : (run.data ?? null),
		isLoading: run.isPending && !load.loadError,
		/** The host answered that it has no such run. */
		isMissing,
		loadError: isMissing ? null : load.loadError,
		isRetrying: !isMissing && load.isRetrying,
		cancel,
	};
}
