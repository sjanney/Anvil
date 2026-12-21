import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

export type HubTask =
	| "text-generation"
	| "image-text-to-text"
	| "feature-extraction"
	| "text-to-image";

export function useHubCatalog({
	kind = "models",
	query = "",
	sort = "downloads",
	task,
}: {
	kind?: "models" | "datasets";
	query?: string;
	sort?: "downloads" | "trendingScore";
	task?: HubTask;
} = {}) {
	const { activeHostUrl, client } = useAnvilHost();
	return useQuery({
		queryKey: ["anvil-hub", activeHostUrl, kind, query, sort, task],
		queryFn: ({ signal }) =>
			client?.anvilRuns[kind].query({ query, sort, task }, { signal }) ?? [],
		enabled: !!client,
		staleTime: 60_000,
		retry: false,
	});
}
