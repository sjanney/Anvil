import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

export function useRunNotes(runId: string) {
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	return useMutation({
		mutationFn: async (notes: { hypothesis?: string; conclusion?: string }) =>
			client?.anvilRuns.note.mutate({ id: runId, ...notes }),
		onSuccess: () =>
			cache.invalidateQueries({ queryKey: ["anvil-training", activeHostUrl] }),
		onError: (error) => toast.error(errorMessage(error)),
	});
}
