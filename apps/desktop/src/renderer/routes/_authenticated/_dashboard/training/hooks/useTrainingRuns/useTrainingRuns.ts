import type { RunSpec } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";

const LIST_POLL_MS = 3000;

export function useTrainingRuns() {
	const { t } = useLingui();
	const { activeHostUrl } = useLocalHostService();
	const client = activeHostUrl
		? getHostServiceClientByUrl(activeHostUrl)
		: null;
	const cache = useQueryClient();
	const runsKey = ["anvil-training", activeHostUrl];
	const runs = useQuery({
		queryKey: [...runsKey, "list"],
		queryFn: () => client?.anvilRuns.list.query() ?? Promise.resolve([]),
		enabled: !!client,
		retry: false,
		refetchInterval: (query) =>
			query.state.status === "error" ? false : LIST_POLL_MS,
	});
	const projects = useQuery({
		queryKey: [...runsKey, "projects"],
		queryFn: () => client?.project.list.query() ?? Promise.resolve([]),
		enabled: !!client,
	});
	const launch = useMutation({
		mutationFn: (input: { projectId: string; spec: RunSpec }) => {
			if (!client) throw new Error(t`The host service is not running`);
			return client.anvilRuns.launch.mutate({
				id: crypto.randomUUID(),
				...input,
			});
		},
		onSuccess: () => cache.invalidateQueries({ queryKey: runsKey }),
	});
	return {
		runs: runs.data ?? [],
		projects: (projects.data ?? []).map(({ id, name }) => ({ id, name })),
		isLoading: !client || runs.isPending,
		error: runs.error,
		refetch: () => void runs.refetch(),
		launch,
	};
}
