import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

export type HubTask =
	| "text-generation"
	| "image-text-to-text"
	| "feature-extraction"
	| "text-to-image";

export interface HubEntry {
	id: string;
	downloads: number;
	likes: number;
	task: string | null;
	gated: boolean;
	parameters?: number | null;
	/** Absent from a host older than this field. */
	fileBytes?: number | null;
	license?: string | null;
}

interface HubCatalogInput {
	kind?: "models" | "datasets";
	query?: string;
	sort?: "downloads" | "trendingScore" | "likes";
	task?: HubTask;
	author?: string;
	maxParameters?: number;
	enabled?: boolean;
}

export function useHubCatalog({
	kind = "models",
	query = "",
	sort = "downloads",
	task,
	author,
	maxParameters,
	enabled = true,
}: HubCatalogInput = {}) {
	const { activeHostUrl, client } = useAnvilHost();
	const input = { query, sort, task, author, maxParameters };
	return useQuery({
		queryKey: ["anvil-hub", activeHostUrl, kind, input],
		queryFn: async ({ signal }): Promise<HubEntry[]> =>
			(await client?.anvilRuns[kind].query(input, { signal })) ?? [],
		enabled: !!client && enabled,
		staleTime: 60_000,
		placeholderData: keepPreviousData,
		retry: false,
	});
}
