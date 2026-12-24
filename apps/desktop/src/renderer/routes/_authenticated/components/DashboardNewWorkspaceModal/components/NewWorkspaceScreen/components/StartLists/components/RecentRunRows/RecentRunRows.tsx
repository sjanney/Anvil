import type { RunMetricSample } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Link } from "@tanstack/react-router";
import { RunStatusGlyph } from "renderer/routes/_authenticated/_dashboard/training/components/RunStatusGlyph";
import { useRunStatusLabel } from "renderer/routes/_authenticated/_dashboard/training/hooks/useRunStatusLabel";
import type { TrainingRunRow } from "renderer/routes/_authenticated/_dashboard/training/types";
import {
	defaultMetric,
	headlineMetric,
	latestSample,
	metricFormat,
	metricLabel,
} from "renderer/routes/_authenticated/_dashboard/training/utils/runMetrics";
import { isContactLost } from "renderer/routes/_authenticated/_dashboard/utils/runPlace";
import { GlideRows, START_ROW_CLASS } from "../GlideRows";
import { RunSparkline } from "../RunSparkline";

export function RecentRunRows({
	runs,
	curves,
}: {
	runs: readonly TrainingRunRow[];
	curves: ReadonlyMap<string, readonly RunMetricSample[]>;
}) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const statusLabel = useRunStatusLabel();
	return (
		<section className="min-w-0">
			<div className="mb-1 flex items-baseline justify-between px-2.5 text-muted-foreground text-xs">
				<h2 className="font-medium">
					<Trans>Recent runs</Trans>
				</h2>
				<Link
					to="/training"
					className="rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
				>
					<Trans>View all</Trans>
				</Link>
			</div>
			<GlideRows>
				{runs.map((run) => {
					const samples = curves.get(run.id) ?? [];
					const key = defaultMetric([
						...new Set(samples.flatMap(({ values }) => Object.keys(values))),
					]);
					const isLost = isContactLost(run);
					const result =
						headlineMetric(run.metrics) ?? latestSample([...samples]);
					const hasNoResult = run.status === "failed" || !result;
					return (
						<li key={run.id} className="min-w-0">
							<Link
								to="/training/$runId"
								params={{ runId: run.id }}
								data-start-row
								title={run.spec.name}
								className={START_ROW_CLASS}
							>
								<RunStatusGlyph status={run.status} isContactLost={isLost} />
								<span className="min-w-0 flex-1 truncate">{run.spec.name}</span>
								{key && (
									<RunSparkline
										values={samples.flatMap(({ values }) => values[key] ?? [])}
									/>
								)}
								<span
									title={result ? metricLabel(result.key) : undefined}
									className="shrink-0 text-muted-foreground text-xs tabular-nums"
								>
									{isLost
										? t`No answer`
										: hasNoResult
											? statusLabel(run.status)
											: formatNumber(
													result.value,
													metricFormat(result.key, result.value),
												)}
								</span>
							</Link>
						</li>
					);
				})}
			</GlideRows>
		</section>
	);
}
