import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

const POLL_MS = 5000;

export function useExperiment(id: string) {
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const experiment = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "experiment", id],
		queryFn: () =>
			client?.anvilRuns.experiments.get.query({ id }) ?? Promise.resolve(null),
		enabled: !!client,
		refetchInterval: (query) =>
			query.state.data?.status === "active" ? POLL_MS : false,
		retry: false,
	});
	const stop = useMutation({
		mutationFn: async () => client?.anvilRuns.experiments.stop.mutate({ id }),
		onSuccess: () =>
			cache.invalidateQueries({ queryKey: ["anvil-training", activeHostUrl] }),
		onError: (error) => toast.error(errorMessage(error)),
	});
	return { experiment, stop };
}
