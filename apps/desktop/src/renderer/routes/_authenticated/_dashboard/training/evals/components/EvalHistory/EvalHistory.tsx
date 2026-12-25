import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Link } from "@tanstack/react-router";
import { AnvilRunStatusBadge } from "../../../../components/AnvilRunStatusBadge";
import type { useTrainingRuns } from "../../../hooks/useTrainingRuns";
import { headlineMetric } from "../../../utils/runMetrics";

type EvalRun = ReturnType<typeof useTrainingRuns>["runs"][number];

export function EvalHistory({ runs }: { runs: EvalRun[] }) {
	const { formatNumber } = useFormat();
	return (
		<section className="overflow-hidden rounded-xl border border-border bg-card">
			<h2 className="px-4 py-3 font-medium">
				<Trans>Recent evals</Trans>
			</h2>
			{runs.length ? (
				<ul className="divide-y divide-border border-border border-t">
					{runs.map((run) => {
						const score = headlineMetric(run.metrics)?.value;
						return (
							<li key={run.id}>
								<Link
									to="/training/$runId"
									params={{ runId: run.id }}
									className="flex items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-fill-hover"
								>
									<span className="min-w-0">
										<span className="block truncate font-medium">
											{run.spec.name}
										</span>
										<span className="block truncate text-muted-foreground text-xs">
											{[run.configuration?.model, run.configuration?.testSet]
												.filter(Boolean)
												.join(" · ")}
										</span>
									</span>
									{run.status === "succeeded" && score !== undefined ? (
										<span className="shrink-0 font-medium tabular-nums">
											{formatNumber(score, {
												style: "percent",
												maximumFractionDigits: 1,
											})}
										</span>
									) : (
										<AnvilRunStatusBadge
											status={run.status}
											className="shrink-0"
										/>
									)}
								</Link>
							</li>
						);
					})}
				</ul>
			) : (
				<p className="border-border border-t p-4 text-muted-foreground text-sm">
					<Trans>No evals yet</Trans>
				</p>
			)}
		</section>
	);
}
