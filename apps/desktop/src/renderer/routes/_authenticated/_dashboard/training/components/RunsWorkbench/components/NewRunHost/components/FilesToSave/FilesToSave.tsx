import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { SavedFiles } from "../../../../../SavedFiles";

/** An older host cannot answer. The form works without this. */
export function FilesToSave({ projectId }: { projectId: string }) {
	const { activeHostUrl, client } = useAnvilHost();
	const { data } = useQuery({
		queryKey: ["anvil-files-to-save", activeHostUrl, projectId],
		queryFn: () => client?.anvilRuns.filesToSave.query({ projectId }) ?? null,
		enabled: !!client && !!projectId,
		staleTime: 0,
		retry: false,
	});
	return data ? <SavedFiles {...data} isPreview /> : null;
}
