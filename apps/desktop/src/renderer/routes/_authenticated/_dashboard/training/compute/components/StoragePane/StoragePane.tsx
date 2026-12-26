import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { alert } from "@superset/ui/atoms/Alert";
import { Skeleton } from "@superset/ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useDeleteRun } from "../../../hooks/useDeleteRun";
import { useModelDownloads } from "../../../hooks/useModelDownloads";
import { StorageView } from "./components/StorageView";
import { useDeleteItems } from "./hooks/useDeleteItems";
import { useOldCheckpoints } from "./hooks/useOldCheckpoints";

/** Counting reads every file of every workspace. */
const CODE_SPACE_STALE_MS = 5 * 60_000;

export function StoragePane({
	activeRunIds,
	back,
}: {
	activeRunIds: ReadonlySet<string>;
	back?: ReactNode;
}) {
	const { t } = useLingui();
	const { activeHostUrl, client } = useAnvilHost();
	const models = useModelDownloads();
	const remove = useDeleteRun();
	const removeItems = useDeleteItems();
	const oldCheckpoints = useOldCheckpoints();
	const storage = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "storage"],
		queryFn: () => client?.anvilRuns.storage.query() ?? Promise.resolve(null),
		enabled: !!client,
		retry: false,
	});
	const code = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "code-space"],
		queryFn: () => client?.anvilRuns.codeSpace.query() ?? Promise.resolve(null),
		enabled: !!client,
		retry: false,
		staleTime: CODE_SPACE_STALE_MS,
	});
	const confirmDeleteRun = (id: string, name: string) =>
		alert({
			title: t`Delete this run?`,
			description: t`${name}, its metrics, logs and checkpoints will be removed from this machine. You cannot undo this.`,
			actions: [
				{ label: t`Cancel`, variant: "outline", onClick: () => {} },
				{
					label: t`Delete`,
					variant: "destructive",
					onClick: () => remove.mutate({ id }),
				},
			],
		});
	const problem = storage.error ?? models.remove.error;
	return (
		<StorageView
			back={back}
			storage={storage.data ?? null}
			models={models.downloads.filter(({ status }) => status === "downloaded")}
			activeRunIds={activeRunIds}
			isDeleting={
				remove.isPending ||
				models.remove.isPending ||
				removeItems.isPending ||
				oldCheckpoints.isPending
			}
			status={
				problem ? (
					<p role="alert" className="text-[13px] text-destructive">
						{errorMessage(problem)}
					</p>
				) : !storage.data ? (
					<Skeleton className="h-24 w-full" />
				) : null
			}
			onDeleteRun={confirmDeleteRun}
			onDeleteModel={(id) => models.confirmRemove(id)}
			onDeleteItems={removeItems.confirm}
			oldCheckpointBytes={oldCheckpoints.bytes}
			onRemoveOldCheckpoints={oldCheckpoints.confirmRemove}
			code={code.data}
		/>
	);
}
