import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { AnvilSectionIntro } from "../../components/AnvilSectionIntro";
import { DiskLimitButton } from "../../components/DiskLimitButton";
import { useRunWaits } from "../../hooks/useRunWaits";
import { useTrainingCompute } from "../../hooks/useTrainingCompute";
import { TrainingWorkspace } from "../components/TrainingWorkspace";
import { useDeleteRun } from "../hooks/useDeleteRun";
import { useTrainingRuns } from "../hooks/useTrainingRuns";
import { ComputeQueue } from "./components/ComputeQueue";
import { DevicePanel } from "./components/DevicePanel";
import { StorageUsage } from "./components/StorageUsage";
import {
	TrainingSettings,
	type TrainingSettingsValue,
} from "./components/TrainingSettings";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/compute/",
)({
	component: TrainingComputePage,
});

function TrainingComputePage() {
	const { t } = useLingui();
	const cache = useQueryClient();
	const { activeHostUrl, client } = useAnvilHost();
	const { runs, isLoading, error } = useTrainingRuns();
	const compute = useTrainingCompute({ live: true });
	const waits = useRunWaits(runs.some(({ status }) => status === "queued"));
	const remove = useDeleteRun();
	const storage = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "storage"],
		queryFn: () => client?.anvilRuns.storage.query() ?? Promise.resolve(null),
		enabled: !!client,
		retry: false,
	});
	const save = useMutation({
		mutationFn: async ({ interpreter, ...limits }: TrainingSettingsValue) => {
			if (!client) throw new Error(t`The host service is not running`);
			if (interpreter !== compute.data?.interpreter)
				await client.anvilRuns.setTrainingPython.mutate({ interpreter });
			await client.anvilRuns.setLimits.mutate(limits);
		},
		onSettled: () =>
			cache.invalidateQueries({ queryKey: ["anvil-training", activeHostUrl] }),
	});

	return (
		<TrainingWorkspace>
			<AnvilSectionIntro
				title={<Trans>Compute</Trans>}
				description={
					<Trans>
						What this machine has for training, and what uses it now.
					</Trans>
				}
				actions={
					<Button asChild size="sm">
						<Link to="/training" search={{ newRun: true }}>
							<Trans>New run</Trans>
						</Link>
					</Button>
				}
			/>
			{compute.error && (
				<p role="alert" className="text-muted-foreground text-sm">
					{errorMessage(compute.error)}
				</p>
			)}
			{compute.isPending && <Skeleton className="h-28 rounded-xl" />}
			{compute.data && (
				<div className="grid min-w-0 items-start gap-4 @min-[820px]:grid-cols-2">
					<div className="grid min-w-0 gap-4">
						<DevicePanel compute={compute.data} />
						<TrainingSettings
							value={{
								interpreter: compute.data.interpreter,
								maxRunMinutes: compute.data.limits.maxRunMinutes,
								stallMinutes: compute.data.limits.stallMinutes,
								minFreeDiskGiB: compute.data.limits.minFreeDiskGiB,
							}}
							isSaving={save.isPending}
							error={save.error ? errorMessage(save.error) : null}
							onSave={save.mutate}
						/>
					</div>
					<div className="grid min-w-0 gap-4">
						<ComputeQueue
							runs={runs}
							waits={waits}
							waitAction={<DiskLimitButton />}
							isLoading={isLoading}
							hasError={!!error}
						/>
						{storage.data && (
							<StorageUsage
								storage={storage.data}
								activeRunIds={
									new Set(
										runs
											.filter(({ finishedAt }) => finishedAt === null)
											.map(({ id }) => id),
									)
								}
								isDeleting={remove.isPending}
								onDelete={(id) => remove.mutate({ id })}
							/>
						)}
					</div>
				</div>
			)}
		</TrainingWorkspace>
	);
}
