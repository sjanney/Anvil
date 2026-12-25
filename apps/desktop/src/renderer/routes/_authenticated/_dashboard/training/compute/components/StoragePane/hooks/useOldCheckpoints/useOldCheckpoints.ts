import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { alert } from "@superset/ui/atoms/Alert";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";

/** The checkpoints that are neither the best nor the last of their run. */
export function useOldCheckpoints() {
	const { t } = useLingui();
	const formatBytes = useFormatBytes();
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const { data } = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "old-checkpoints"],
		queryFn: () =>
			client?.anvilRuns.oldCheckpoints.query() ?? Promise.resolve(null),
		enabled: !!client,
		retry: false,
	});
	const remove = useMutation({
		mutationFn: async () => {
			if (!client) throw new Error(t`The host service is not running`);
			await client.anvilRuns.removeOldCheckpoints.mutate();
		},
		onError: (error) => toast.error(errorMessage(error)),
		onSettled: () =>
			cache.invalidateQueries({ queryKey: ["anvil-training", activeHostUrl] }),
	});
	const confirmRemove = () =>
		alert({
			title: t`Remove old checkpoints?`,
			description: t`This frees about ${formatBytes(data?.bytes ?? 0)}. Each run keeps its best and its last checkpoint, the ones that you chose to keep, and all that have no score. You cannot undo this.`,
			actions: [
				{ label: t`Cancel`, variant: "outline", onClick: () => {} },
				{
					label: t`Remove`,
					variant: "destructive",
					onClick: () => remove.mutate(),
				},
			],
		});
	return {
		bytes: data?.bytes ?? 0,
		isPending: remove.isPending,
		confirmRemove,
	};
}
