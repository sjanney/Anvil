import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

export function useDatasetPreview(id: string | null) {
	const { activeHostUrl, client } = useAnvilHost();
	return useQuery({
		queryKey: ["anvil-dataset-preview", activeHostUrl, id],
		queryFn: () =>
			client && id ? client.anvilRuns.datasetPreview.query({ id }) : null,
		enabled: !!client && id !== null,
		staleTime: Number.POSITIVE_INFINITY,
		retry: false,
	});
}
