import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

/** Says that a checkpoint is never removed by age, or takes that back. */
export function useKeepCheckpoint(runId: string) {
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	return useMutation({
		mutationFn: async ({ name, keep }: { name: string; keep: boolean }) =>
			client?.anvilRuns.keepCheckpoint.mutate({ id: runId, name, keep }),
		onSuccess: () =>
			cache.invalidateQueries({ queryKey: ["anvil-training", activeHostUrl] }),
		onError: (error) => toast.error(errorMessage(error)),
	});
}
