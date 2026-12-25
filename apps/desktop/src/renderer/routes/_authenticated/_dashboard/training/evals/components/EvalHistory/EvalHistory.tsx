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
		<section className="shrink-0 border-border border-t @min-[830px]:w-72 @min-[830px]:overflow-y-auto @min-[830px]:border-t-0 @min-[830px]:border-l">
			<h2 className="px-3.5 pt-3 pb-1.5 text-muted-foreground text-xs">
				<Trans>Recent evals</Trans>
			</h2>
			{runs.length ? (
				<ul className="px-1.5 pb-3">
					{runs.map((run) => {
						const score = headlineMetric(run.metrics)?.value;
						return (
							<li key={run.id}>
								<Link
									to="/training/$runId"
									params={{ runId: run.id }}
									className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-fill-hover focus-visible:outline"
								>
									<span className="min-w-0">
										<span className="block truncate">{run.spec.name}</span>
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
				<p className="px-3.5 pb-3 text-[13px] text-muted-foreground">
					<Trans>No evals yet</Trans>
				</p>
			)}
		</section>
	);
}
