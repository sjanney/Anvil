import type { RunLabels } from "@anvil/core";
import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

export function useRunLabels(runId: string) {
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	return useMutation({
		mutationFn: async (labels: RunLabels) =>
			client?.anvilRuns.label.mutate({ id: runId, ...labels }),
		onSuccess: () =>
			cache.invalidateQueries({ queryKey: ["anvil-training", activeHostUrl] }),
		onError: (error) => toast.error(errorMessage(error)),
	});
}
