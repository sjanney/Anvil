import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import type { HubEntry } from "../useHubCatalog";

/** One model from Hugging Face, for a model that no list on the screen holds. */
export function useHubModel(id: string | null) {
	const { activeHostUrl, client } = useAnvilHost();
	return useQuery({
		queryKey: ["anvil-hub-model", activeHostUrl, id],
		queryFn: async (): Promise<HubEntry | null> =>
			client && id ? client.anvilRuns.model.query({ id }) : null,
		enabled: !!client && id !== null,
		staleTime: 60_000,
		retry: false,
	});
}
