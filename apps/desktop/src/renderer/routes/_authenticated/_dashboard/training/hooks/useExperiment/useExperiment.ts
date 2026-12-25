import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { isNotFound, useLoadState } from "../../../hooks/useLoadState";

const POLL_MS = 5000;

export function useExperiment(id: string) {
	const { activeHostUrl, client, isOffline } = useAnvilHost();
	const cache = useQueryClient();
	const experiment = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "experiment", id],
		queryFn: () =>
			client?.anvilRuns.experiments.get.query({ id }) ?? Promise.resolve(null),
		enabled: !!client,
		refetchInterval: (query) => {
			const { data, error } = query.state;
			if (error) return isNotFound(error) ? false : POLL_MS;
			return data?.status === "active" ? POLL_MS : false;
		},
		retry: false,
		placeholderData: (previous, query) =>
			query?.queryKey[3] === id ? previous : undefined,
	});
	const load = useLoadState(experiment, `${activeHostUrl}/${id}`, isOffline);
	const stop = useMutation({
		mutationFn: async () => client?.anvilRuns.experiments.stop.mutate({ id }),
		onSuccess: () =>
			cache.invalidateQueries({ queryKey: ["anvil-training", activeHostUrl] }),
		onError: (error) => toast.error(errorMessage(error)),
	});
	const saveReport = useMutation({
		mutationFn: async () =>
			client?.anvilRuns.experiments.saveReport.mutate({ id }),
		onError: (error) => toast.error(errorMessage(error)),
	});
	return {
		experiment,
		stop,
		saveReport,
		isMissing:
			experiment.data === null ||
			isNotFound(experiment.error ?? load.loadError),
		loadError: load.loadError,
		isRetrying: load.isRetrying,
	};
}
