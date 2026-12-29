import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

const POLL_MS = 3000;

export function useTeam(id: string) {
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const team = useQuery({
		queryKey: ["anvil-teams", activeHostUrl, "team", id],
		queryFn: () =>
			client?.anvilTeams.get.query({ id }) ?? Promise.resolve(null),
		enabled: !!client,
		refetchInterval: (query) =>
			query.state.data?.status === "active" ? POLL_MS : false,
		retry: false,
	});
	const settled = {
		onSettled: () =>
			cache.invalidateQueries({ queryKey: ["anvil-teams", activeHostUrl] }),
		onError: (error: unknown) => toast.error(errorMessage(error)),
	};
	const stopTeam = useMutation({
		mutationFn: async () => client?.anvilTeams.stop.mutate({ id }),
		...settled,
	});
	const stopTask = useMutation({
		mutationFn: async (taskId: string) =>
			client?.anvilTeams.stopTask.mutate({ id: taskId }),
		...settled,
	});
	const continueTask = useMutation({
		mutationFn: async ({
			taskId,
			message,
		}: {
			taskId: string;
			/** Absent to start a task again as it was. */
			message?: string;
		}) =>
			client?.anvilTeams.continueTask.mutate({
				id: taskId,
				message,
				fromUser: true,
			}),
		...settled,
	});
	return { team, stopTeam, stopTask, continueTask };
}
