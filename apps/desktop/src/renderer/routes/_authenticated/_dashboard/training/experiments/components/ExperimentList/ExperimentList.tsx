import type { ExperimentStatus } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Link } from "@tanstack/react-router";
import { LuChevronRight } from "react-icons/lu";
import { ExperimentStatusBadge } from "../../../components/ExperimentStatusBadge";
import { metricFormat, metricLabel } from "../../../utils/runMetrics";

export interface ExperimentRow {
	id: string;
	projectId: string;
	goal: string;
	metric: string;
	direction: "min" | "max";
	target: number | null;
	status: ExperimentStatus;
	conclusion: string | null;
	createdAt: number;
	/** Since when nothing runs and no agent continues it. */
	stalledAt?: number | null;
}

export function ExperimentList({
	experiments,
	projectNames,
	now,
}: {
	experiments: ExperimentRow[];
	projectNames: ReadonlyMap<string, string>;
	now: number;
}) {
	const { formatNumber, formatRelativeTime } = useFormat();
	return (
		<ul className="divide-y divide-border overflow-hidden rounded-lg border border-border/70 bg-[var(--anvil-surface)]">
			{experiments.map((experiment) => {
				const metric = metricLabel(experiment.metric);
				const target =
					experiment.target === null
						? null
						: formatNumber(
								experiment.target,
								metricFormat(experiment.metric, experiment.target),
							);
				return (
					<li key={experiment.id}>
						<Link
							to="/training/experiments/$experimentId"
							params={{ experimentId: experiment.id }}
							className="group flex min-w-0 items-center gap-4 px-3 py-2.5 hover:bg-fill-hover focus-visible:outline focus-visible:-outline-offset-2"
						>
							<span className="min-w-0 flex-1 space-y-0.5">
								<span className="block truncate font-medium text-[13px]">
									{experiment.goal}
								</span>
								<span className="block truncate text-muted-foreground text-xs">
									{projectNames.has(experiment.projectId) &&
										`${projectNames.get(experiment.projectId)} · `}
									{target === null ? (
										experiment.direction === "min" ? (
											<Trans>Lower {metric}</Trans>
										) : (
											<Trans>Raise {metric}</Trans>
										)
									) : experiment.direction === "min" ? (
										<Trans>
											{metric} of {target} or less
										</Trans>
									) : (
										<Trans>
											{metric} of {target} or more
										</Trans>
									)}
									{` · ${formatRelativeTime(experiment.createdAt, now)}`}
								</span>
								{experiment.stalledAt != null && (
									<span className="block text-muted-foreground text-xs">
										<Trans>
											Nothing is running, and its agent has stopped. Open it to
											continue.
										</Trans>
									</span>
								)}
								{experiment.conclusion && (
									<span className="line-clamp-2 block text-muted-foreground text-xs">
										{experiment.conclusion}
									</span>
								)}
							</span>
							<ExperimentStatusBadge
								status={experiment.status}
								isStalled={experiment.stalledAt != null}
							/>
							<LuChevronRight
								aria-hidden
								className="size-3.5 shrink-0 text-muted-foreground"
							/>
						</Link>
					</li>
				);
			})}
		</ul>
	);
}
