import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { LuArrowRight } from "react-icons/lu";
import { AnvilRunDelta } from "../../../components/AnvilRunDelta";
import type { TrainingRunRow } from "../../../training/components/TrainingRunsView/types";
import {
	headlineMetric,
	metricFormat,
	metricLabel,
	previousBest,
} from "../../../training/utils/runMetrics";

const MAX_RESULTS = 6;

/** The latest finished runs with the one number that says how each did. */
export function HomeResults({
	runs,
	projectNames,
	now,
	onOpenRun,
	onOpenAll,
}: {
	runs: TrainingRunRow[];
	projectNames: ReadonlyMap<string, string>;
	now: number;
	onOpenRun: (runId: string) => void;
	onOpenAll: () => void;
}) {
	const { formatNumber, formatRelativeTime } = useFormat();
	const finished = runs
		.filter(({ status }) => status === "succeeded")
		.toSorted((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
		.slice(0, MAX_RESULTS);
	if (finished.length === 0) return null;
	return (
		<section className="@container min-w-0 space-y-2.5">
			<header className="flex items-center justify-between gap-2">
				<h2 className="font-medium text-base">
					<Trans>Latest results</Trans>
				</h2>
				<Button
					size="sm"
					variant="ghost"
					className="text-muted-foreground"
					onClick={onOpenAll}
				>
					<Trans>All runs</Trans>
					<LuArrowRight aria-hidden className="size-3.5" />
				</Button>
			</header>
			<ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
				{finished.map((run) => {
					const metric = headlineMetric(run.metrics);
					return (
						<li key={run.id}>
							<button
								type="button"
								onClick={() => onOpenRun(run.id)}
								className="flex w-full min-w-0 items-center gap-4 px-4 py-2.5 text-left hover:bg-fill-hover focus-visible:outline focus-visible:-outline-offset-2"
							>
								<span className="min-w-0 flex-1">
									<span className="block truncate font-medium text-sm">
										{run.spec.name}
									</span>
									<span className="block truncate text-muted-foreground text-xs">
										{projectNames.has(run.projectId) &&
											`${projectNames.get(run.projectId)} · `}
										{formatRelativeTime(run.finishedAt ?? run.createdAt, now)}
									</span>
								</span>
								{metric && (
									<>
										<AnvilRunDelta
											metric={metric}
											previousBest={previousBest(run, runs)}
											className="hidden shrink-0 @min-[620px]:inline"
										/>
										<span className="w-28 shrink-0 text-right">
											<span className="block font-medium text-sm tabular-nums">
												{formatNumber(
													metric.value,
													metricFormat(metric.key, metric.value),
												)}
											</span>
											<span
												className="block truncate text-muted-foreground text-xs"
												title={metric.key}
											>
												{metricLabel(metric.key)}
											</span>
										</span>
									</>
								)}
							</button>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
