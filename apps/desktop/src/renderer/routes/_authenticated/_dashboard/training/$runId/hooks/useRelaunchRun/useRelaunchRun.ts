import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

export type Relaunch =
	| { from: "checkpoint"; checkpoint?: string }
	| { from: "start"; seed?: number; exact?: boolean };

/** Starts a new run from an ended one and opens it. */
export function useRelaunchRun(runId: string) {
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const navigate = useNavigate();
	return useMutation({
		mutationFn: async (request: Relaunch) => {
			if (!client) return null;
			if (request.from === "checkpoint")
				return client.anvilRuns.resume.mutate({
					id: runId,
					checkpoint: request.checkpoint,
				});
			const { seed, exact } = request;
			return (await client.anvilRuns.rerun.mutate({ id: runId, seed, exact }))
				.run;
		},
		onSuccess: (started) => {
			void cache.invalidateQueries({
				queryKey: ["anvil-training", activeHostUrl],
			});
			if (started)
				void navigate({
					to: "/training/$runId",
					params: { runId: started.id },
				});
		},
		onError: (error) => toast.error(errorMessage(error)),
	});
}
