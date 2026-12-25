import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDocumentVisible } from "renderer/hooks/useDocumentVisible";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { activeRunPoll } from "../../utils/activeRunPoll";
import { isNotFound, useLoadState } from "../useLoadState";

const ACTIVE_POLL_MS = 2000;

export function useAnvilRun(runId: string | null) {
	const { activeHostUrl, client, isOffline } = useAnvilHost();
	const isVisible = useDocumentVisible();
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
		refetchInterval: activeRunPoll(ACTIVE_POLL_MS),
		// A window beside an editor has no focus, but a person watches it.
		refetchIntervalInBackground: isVisible,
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
		onError: (error) => toast.error(errorMessage(error)),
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
