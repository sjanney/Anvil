import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import { cn } from "@superset/ui/utils";
import { LuActivity, LuArrowUpRight } from "react-icons/lu";
import { AnvilRunStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunStatusBadge";
import type { TrainingRunRow } from "renderer/routes/_authenticated/_dashboard/training/components/TrainingRunsView/types";

interface RecentTrainingRunsProps {
	runs: TrainingRunRow[];
	isLoading: boolean;
	hasError: boolean;
	onOpenTraining: () => void;
	onSelectRun: (runId: string) => void;
	selectedRunId: string | null;
}

export function RecentTrainingRuns({
	runs,
	isLoading,
	hasError,
	onOpenTraining,
	onSelectRun,
	selectedRunId,
}: RecentTrainingRunsProps) {
	const recentRuns = runs.slice(0, 6);

	return (
		<section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card">
			<div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
				<h2 className="flex min-w-0 items-center gap-2 font-medium">
					<LuActivity
						aria-hidden
						className="size-4 shrink-0 text-[var(--anvil-ink-blue)]"
					/>
					<Trans>Training runs</Trans>
				</h2>
				<Button
					variant="ghost"
					size="sm"
					className="rounded-full"
					onClick={onOpenTraining}
				>
					<Trans>View all</Trans>
					<LuArrowUpRight aria-hidden className="size-3.5" />
				</Button>
			</div>
			{recentRuns.length > 0 ? (
				<ul className="flex flex-1 flex-col divide-y divide-border border-t border-border">
					{recentRuns.map((run) => (
						<li key={run.id} className="flex flex-1">
							<button
								type="button"
								onClick={() => onSelectRun(run.id)}
								aria-pressed={run.id === selectedRunId}
								className={cn(
									"flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left sm:px-6 text-sm hover:bg-muted/40 focus-visible:outline focus-visible:-outline-offset-2",
									run.id === selectedRunId &&
										"bg-[var(--anvil-air)] shadow-[inset_2px_0_var(--anvil-ink-blue)]",
								)}
							>
								<span
									className="min-w-0 truncate font-medium"
									title={run.spec.name}
								>
									{run.spec.name}
								</span>
								<AnvilRunStatusBadge status={run.status} className="shrink-0" />
							</button>
						</li>
					))}
				</ul>
			) : (
				<div className="min-h-20 border-t border-border px-4 py-4 text-muted-foreground text-sm">
					{isLoading ? (
						<Skeleton className="h-4 w-2/3" />
					) : hasError ? (
						<Trans>Couldn't load training runs</Trans>
					) : (
						<Trans>No runs yet</Trans>
					)}
				</div>
			)}
		</section>
	);
}
