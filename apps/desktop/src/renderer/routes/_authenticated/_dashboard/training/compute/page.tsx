import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import { Progress } from "@superset/ui/progress";
import { Skeleton } from "@superset/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LuCpu, LuHardDrive } from "react-icons/lu";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { AnvilSectionIntro } from "../../components/AnvilSectionIntro";
import { TrainingWorkspace } from "../components/TrainingWorkspace";
import { useTrainingRuns } from "../hooks/useTrainingRuns";
import { ComputeQueue } from "./components/ComputeQueue";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/compute/",
)({
	component: TrainingComputePage,
});

function TrainingComputePage() {
	const { t } = useLingui();
	const cache = useQueryClient();
	const { activeHostUrl, client } = useAnvilHost();
	const { formatNumber } = useFormat();
	const training = useTrainingRuns();
	const compute = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "compute"],
		queryFn: () => client?.anvilRuns.compute.query() ?? Promise.resolve(null),
		enabled: !!client,
		refetchInterval: (entry) => (entry.state.status === "error" ? false : 5000),
		retry: false,
	});

	const python = useMutation({
		mutationFn: async (interpreter: string | null) => {
			if (!client) throw new Error(t`The host service is not running`);
			return client.anvilRuns.setTrainingPython.mutate({ interpreter });
		},
		onSuccess: () =>
			cache.invalidateQueries({
				queryKey: ["anvil-training", activeHostUrl, "compute"],
			}),
	});

	return (
		<TrainingWorkspace>
			<AnvilSectionIntro
				title={<Trans>Compute</Trans>}
				description={
					<Trans>
						What this machine has for training, and the runs using it.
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
				<div className="grid min-w-0 flex-1 gap-4 @min-[820px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
					<section className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
						<h2 className="px-4 py-3 font-medium text-lg">
							<Trans>This device</Trans>
						</h2>
						<dl className="grid grid-cols-2 divide-x divide-border border-border border-y bg-background/60">
							<div className="min-w-0 px-4 py-3">
								<dt className="flex items-center gap-2 text-muted-foreground text-xs">
									<LuCpu aria-hidden className="size-3.5" />
									<Trans>Python 3</Trans>
								</dt>
								<dd className="mt-1 font-medium text-lg">
									{compute.data.python ?? <Trans>Unavailable</Trans>}
								</dd>
							</div>
							<div className="min-w-0 px-4 py-3">
								<dt className="flex items-center gap-2 text-muted-foreground text-xs">
									<LuHardDrive aria-hidden className="size-3.5" />
									<Trans>Free disk space</Trans>
								</dt>
								<dd className="mt-1 font-medium text-lg tabular-nums">
									{compute.data.freeDiskBytes === null
										? "—"
										: formatNumber(compute.data.freeDiskBytes / 1e9, {
												style: "unit",
												unit: "gigabyte",
												maximumFractionDigits: 1,
											})}
								</dd>
							</div>
						</dl>
						<section className="space-y-3 p-4">
							<h2 className="font-medium text-base">
								<Trans>GPUs</Trans>
							</h2>
							{compute.data.gpus.length === 0 ? (
								<p className="rounded-lg border border-dashed border-border px-4 py-5 text-muted-foreground text-sm">
									<Trans>No CUDA GPUs detected.</Trans>
								</p>
							) : (
								<ul className="grid gap-3 sm:grid-cols-2">
									{compute.data.gpus.map((gpu) => (
										<li
											key={gpu.id}
											className="space-y-3 rounded-xl border border-border bg-card p-4"
										>
											<h3 className="font-medium">
												{gpu.name} · {gpu.id}
											</h3>
											<dl className="grid grid-cols-2 gap-3 text-sm">
												<div>
													<dt className="text-muted-foreground">
														<Trans>Memory</Trans>
													</dt>
													<dd className="tabular-nums">
														{gpu.usedMiB === null || gpu.memoryMiB === null
															? "—"
															: `${formatNumber(gpu.usedMiB / 1024, { maximumFractionDigits: 1 })} / ${formatNumber(gpu.memoryMiB / 1024, { style: "unit", unit: "gigabyte", maximumFractionDigits: 0 })}`}
													</dd>
													{gpu.usedMiB !== null &&
														gpu.memoryMiB !== null &&
														gpu.memoryMiB > 0 && (
															<Progress
																aria-label={t`Memory`}
																value={Math.min(
																	100,
																	(gpu.usedMiB / gpu.memoryMiB) * 100,
																)}
																className="mt-2 h-1.5"
															/>
														)}
												</div>
												<div>
													<dt className="text-muted-foreground">
														<Trans>Usage</Trans>
													</dt>
													<dd className="tabular-nums">
														{gpu.utilization === null
															? "—"
															: formatNumber(gpu.utilization / 100, {
																	style: "percent",
																})}
													</dd>
													{gpu.utilization !== null && (
														<Progress
															aria-label={t`Usage`}
															value={Math.max(
																0,
																Math.min(100, gpu.utilization),
															)}
															className="mt-2 h-1.5"
														/>
													)}
												</div>
											</dl>
										</li>
									))}
								</ul>
							)}
						</section>
						<div className="mt-auto">
							<form
								className="space-y-3 border-border border-t p-4"
								onSubmit={(event) => {
									event.preventDefault();
									const path = String(
										new FormData(event.currentTarget).get("interpreter") ?? "",
									).trim();
									python.mutate(path || null);
								}}
							>
								<Label htmlFor="training-python">
									<Trans>Python executable</Trans>
								</Label>
								<div className="flex flex-wrap items-center gap-2">
									<Input
										id="training-python"
										name="interpreter"
										key={compute.data.interpreter ?? ""}
										defaultValue={compute.data.interpreter ?? ""}
										placeholder="python3"
										className="min-w-28 flex-1"
									/>
									<Button type="submit" disabled={python.isPending}>
										<Trans>Save</Trans>
									</Button>
								</div>
								{python.error && (
									<p role="alert" className="text-destructive text-sm">
										{errorMessage(python.error)}
									</p>
								)}
							</form>
						</div>
					</section>
					<ComputeQueue
						runs={training.runs}
						active={compute.data.queue?.active ?? 0}
						queued={compute.data.queue?.queued ?? 0}
						isLoading={training.isLoading}
						hasError={!!training.error}
					/>
				</div>
			)}
		</TrainingWorkspace>
	);
}
