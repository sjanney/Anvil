import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

/** The saved code of a run never changes, so one read is enough. */
export function useSavedFiles(runId: string, enabled: boolean) {
	const { activeHostUrl, client } = useAnvilHost();
	return useQuery({
		queryKey: ["anvil-saved-files", activeHostUrl, runId],
		queryFn: () => client?.anvilRuns.savedFiles.query({ id: runId }) ?? null,
		enabled: !!client && enabled,
		staleTime: Number.POSITIVE_INFINITY,
		retry: false,
	});
}
