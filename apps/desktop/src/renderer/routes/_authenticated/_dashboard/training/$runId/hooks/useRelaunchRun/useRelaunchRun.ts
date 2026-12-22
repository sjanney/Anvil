import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

/** Starts a new run from an ended one and opens it. */
export function useRelaunchRun(runId: string) {
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const navigate = useNavigate();
	return useMutation({
		mutationFn: async (from: "checkpoint" | "start") => {
			if (!client) return null;
			return from === "checkpoint"
				? client.anvilRuns.resume.mutate({ id: runId })
				: (await client.anvilRuns.rerun.mutate({ id: runId })).run;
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
