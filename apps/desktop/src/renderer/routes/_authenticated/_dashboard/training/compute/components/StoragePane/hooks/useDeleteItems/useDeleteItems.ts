import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { alert } from "@superset/ui/atoms/Alert";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import { deleteItems, type StoredItem } from "../../utils/deleteItems";

/** Deletes several runs and models after one question. */
export function useDeleteItems() {
	const { t } = useLingui();
	const formatBytes = useFormatBytes();
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const remove = useMutation({
		mutationFn: (items: readonly StoredItem[]) =>
			deleteItems(items, async ({ kind, id }) => {
				if (!client) throw new Error(t`The host service is not running`);
				await (kind === "model"
					? client.anvilRuns.removeModel.mutate({ id })
					: client.anvilRuns.remove.mutate({ id }));
			}),
		onSuccess: ([problem, ...others]) => {
			if (!problem) return;
			const count = others.length + 1;
			toast.error(
				t`${plural(count, { one: "# item was not deleted.", other: "# items were not deleted." })}`,
				{ description: errorMessage(problem) },
			);
		},
		onSettled: () => {
			for (const key of ["anvil-training", "anvil-model-downloads"])
				void cache.invalidateQueries({ queryKey: [key, activeHostUrl] });
		},
	});
	const confirm = (items: readonly StoredItem[], bytes: number) =>
		alert({
			title: t`${plural(items.length, { one: "Delete # item?", other: "Delete # items?" })}`,
			description: t`This frees about ${formatBytes(bytes)}. Runs lose their metrics, logs and checkpoints. Other tools that use a deleted model must download it again. You cannot undo this.`,
			actions: [
				{ label: t`Cancel`, variant: "outline", onClick: () => {} },
				{
					label: t`Delete`,
					variant: "destructive",
					onClick: () => remove.mutate(items),
				},
			],
		});
	return { confirm, isPending: remove.isPending };
}
