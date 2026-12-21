import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

export function DownloadedModelOptions({ id }: { id: string }) {
	const { activeHostUrl, client } = useAnvilHost();
	const downloads = useQuery({
		queryKey: ["anvil-model-downloads", activeHostUrl],
		queryFn: () => client?.anvilRuns.modelDownloads.query() ?? [],
		enabled: !!client,
		retry: false,
	});
	return (
		<datalist id={id}>
			{downloads.data
				?.filter(({ status }) => status === "downloaded")
				.map(({ id }) => (
					<option key={id} value={id} />
				))}
		</datalist>
	);
}
