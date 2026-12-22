import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

/** The saved code of a run never changes, so one read of a pair is enough. */
export function useCodeDiff(runId: string, from: string | undefined) {
	const { activeHostUrl, client } = useAnvilHost();
	return useQuery({
		queryKey: ["anvil-code-diff", activeHostUrl, from, runId],
		queryFn: () =>
			client && from
				? client.anvilRuns.codeDiff.query({ id: runId, from })
				: null,
		enabled: !!client && !!from,
		staleTime: Number.POSITIVE_INFINITY,
		retry: false,
	});
}
