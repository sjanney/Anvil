import { Trans, useLingui } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { cn } from "@superset/ui/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";
import type { RunCost } from "../../../../utils/runCost";
import { isContactLost } from "../../../../utils/runPlace";
import { RunStatusGlyph } from "../../../components/RunStatusGlyph";
import { TABLE_CELL, TABLE_HEAD } from "../../../constants";
import type { TrainingRunRow } from "../../../types";
import { runMeasurements } from "../../../utils/runMeasurements";
import { headlineMetric, metricFormat } from "../../../utils/runMetrics";

const SHOWN = 8;

/** The last runs on one processor. A measured column shows only when a run has it. */
export function ProcessorRuns({
	runs,
	now,
	costOf,
}: {
	runs: TrainingRunRow[];
	now: number;
	/** Set for rented GPUs. */
	costOf?: (run: TrainingRunRow) => RunCost | null;
}) {
	const { t } = useLingui();
	const { formatCompactRelativeTime, formatCurrency, formatNumber } =
		useFormat();
	const formatBytes = useFormatBytes();
	const shown = runs
		.filter(({ startedAt }) => startedAt !== null)
		.toSorted((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
		.slice(0, SHOWN);
	const columns: {
		key: string;
		label: ReactNode;
		read: (run: TrainingRunRow) => string | null;
	}[] = [
		{
			key: "result",
			label: <Trans>Result</Trans>,
			read: ({ metrics }: TrainingRunRow) => {
				const result = headlineMetric(metrics);
				return (
					result &&
					formatNumber(result.value, metricFormat(result.key, result.value))
				);
			},
		},
		{
			key: "steps",
			label: <Trans>Steps/min</Trans>,
			read: ({ metrics }: TrainingRunRow) => {
				const { stepsPerMinute } = runMeasurements(metrics);
				return stepsPerMinute === null
					? null
					: formatNumber(stepsPerMinute, { maximumFractionDigits: 1 });
			},
		},
		{
			key: "memory",
			label: <Trans>Peak memory</Trans>,
			read: ({ metrics }: TrainingRunRow) => {
				const { peakMemoryBytes } = runMeasurements(metrics);
				return peakMemoryBytes === null ? null : formatBytes(peakMemoryBytes);
			},
		},
		{
			key: "time",
			label: <Trans context="how long a run took">Time</Trans>,
			read: ({ startedAt, finishedAt }: TrainingRunRow) =>
				startedAt === null ? null : formatElapsed(startedAt, finishedAt ?? now),
		},
		{
			key: "started",
			label: <Trans>Started</Trans>,
			read: ({ startedAt }: TrainingRunRow) =>
				startedAt === null ? null : formatCompactRelativeTime(startedAt, now),
		},
		{
			key: "cost",
			label: <Trans>Cost</Trans>,
			read: (run: TrainingRunRow) => {
				const cost = costOf?.(run);
				return cost ? formatCurrency(cost.usd) : null;
			},
		},
	].filter(({ read }) => shown.some((run) => read(run) !== null));

	return (
		<section className="min-w-0">
			<h3 className="text-muted-foreground text-xs">
				<Trans>Recent runs</Trans>
			</h3>
			{shown.length === 0 ? (
				<p className="pt-1.5 text-[13px]">
					<Trans>No runs here yet.</Trans>
				</p>
			) : (
				<div className="overflow-x-auto">
					<table className="w-full text-[13px]">
						<thead>
							<tr>
								<th scope="col" className={cn(TABLE_HEAD, "text-left")}>
									<Trans context="a training run">Run</Trans>
								</th>
								{columns.map(({ key, label }) => (
									<th
										key={key}
										scope="col"
										className={cn(
											TABLE_HEAD,
											"whitespace-nowrap pl-4 text-right",
										)}
									>
										{label}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{shown.map((run) => (
								<tr key={run.id}>
									<th
										scope="row"
										className={cn(
											TABLE_CELL,
											"w-2/5 min-w-40 max-w-0 text-left font-normal",
										)}
									>
										<span className="flex min-w-0 items-center gap-2">
											<RunStatusGlyph
												status={run.status}
												isContactLost={isContactLost(run)}
											/>
											<Link
												to="/training/$runId"
												params={{ runId: run.id }}
												title={run.spec.name}
												className="truncate hover:underline"
											>
												{run.spec.name}
											</Link>
											{run.spec.seed !== undefined && (
												<span className="shrink-0 text-muted-foreground tabular-nums">
													{t`seed ${formatNumber(run.spec.seed)}`}
												</span>
											)}
										</span>
									</th>
									{columns.map(({ key, read }) => (
										<td
											key={key}
											className={cn(
												TABLE_CELL,
												"whitespace-nowrap pl-4 text-right tabular-nums",
												key === "started" && "text-muted-foreground",
											)}
										>
											{read(run) ?? (
												<span className="text-muted-foreground">—</span>
											)}
										</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</section>
	);
}
