import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import type { TrainingRunRow } from "../../types";

/** Deletes a run, or only one of its checkpoints. */
export function useDeleteRun() {
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const runsKey = ["anvil-training", activeHostUrl];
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
		onSuccess: (_, { id, checkpoint }) => {
			if (!checkpoint)
				cache.setQueriesData<TrainingRunRow[]>(
					{ queryKey: [...runsKey, "list"] },
					(runs) => runs?.filter((run) => run.id !== id),
				);
			void cache.invalidateQueries({
				queryKey: runsKey,
				// The page of a deleted run is about to close, and has nothing to ask for.
				predicate: ({ queryKey }) =>
					!!checkpoint || queryKey[2] !== "run" || queryKey[3] !== id,
			});
		},
		onError: (error) => toast.error(errorMessage(error)),
	});
}
