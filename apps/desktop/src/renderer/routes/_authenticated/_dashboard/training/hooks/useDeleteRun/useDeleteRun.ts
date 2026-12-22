import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

/** Deletes a run, or only one of its checkpoints. */
export function useDeleteRun() {
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	return useMutation({
		mutationFn: async ({
			id,
			checkpoint,
		}: {
			id: string;
			checkpoint?: string;
		}) =>
			checkpoint
				? client?.anvilRuns.removeCheckpoint.mutate({ id, name: checkpoint })
				: client?.anvilRuns.remove.mutate({ id }),
		onSuccess: () =>
			cache.invalidateQueries({ queryKey: ["anvil-training", activeHostUrl] }),
		onError: (error) => toast.error(errorMessage(error)),
	});
}
