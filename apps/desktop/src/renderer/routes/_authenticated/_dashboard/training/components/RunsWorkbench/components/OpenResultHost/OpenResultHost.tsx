import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { OpenResultDialog } from "./components/OpenResultDialog";

/** Reads a shared folder, and runs its code only after the person agrees. */
export function OpenResultHost({
	folder,
	projects,
	defaultProjectId,
	onClose,
	onStarted,
}: {
	folder: string;
	projects: { id: string; name: string }[];
	defaultProjectId: string | undefined;
	onClose: () => void;
	onStarted: (runId: string) => void;
}) {
	const { t } = useLingui();
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const [chosenProjectId, setProjectId] = useState<string>();
	const projectId =
		[chosenProjectId, defaultProjectId].find((id) =>
			projects.some((project) => project.id === id),
		) ?? projects[0]?.id;
	const result = useQuery({
		queryKey: ["anvil-shared-result", activeHostUrl, folder, projectId],
		queryFn: () => {
			if (!client || !projectId)
				throw new Error(t`The host service is not running`);
			return client.anvilRuns.openResult.query({ folder, projectId });
		},
		enabled: !!projectId,
		gcTime: 0,
		retry: false,
	});
	const start = useMutation({
		mutationFn: async (digest: string) => {
			if (!client || !projectId)
				throw new Error(t`The host service is not running`);
			return client.anvilRuns.rerunResult.mutate({
				folder,
				projectId,
				digest,
				newId: crypto.randomUUID(),
			});
		},
		onSuccess: (run) => {
			void cache.invalidateQueries({
				queryKey: ["anvil-training", activeHostUrl],
			});
			if (run) onStarted(run.id);
		},
	});
	const problem = start.error ?? result.error;
	return (
		<OpenResultDialog
			// Another version of the folder needs a new yes.
			key={result.data?.digest}
			folder={folder}
			projects={projects}
			projectId={projectId}
			onProject={setProjectId}
			result={result.data}
			error={problem ? errorMessage(problem) : null}
			isStarting={start.isPending}
			onRefresh={() => {
				start.reset();
				void result.refetch();
			}}
			onStart={() => result.data && start.mutate(result.data.digest)}
			onClose={onClose}
		/>
	);
}
