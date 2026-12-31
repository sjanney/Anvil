import { Trans, useLingui } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { Link } from "@tanstack/react-router";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";
import type { RunCost } from "../../../../utils/runCost";
import { isContactLost } from "../../../../utils/runPlace";
import {
	type MeasuredColumn,
	MeasuredTable,
} from "../../../components/MeasuredTable";
import { PaneSection } from "../../../components/PaneSection";
import { RunStatusGlyph } from "../../../components/RunStatusGlyph";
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
	const columns: MeasuredColumn<TrainingRunRow>[] = [
		{
			key: "result",
			label: <Trans>Result</Trans>,
			read: ({ metrics }) => {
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
			read: ({ metrics }) => {
				const { stepsPerMinute } = runMeasurements(metrics);
				return stepsPerMinute === null
					? null
					: formatNumber(stepsPerMinute, { maximumFractionDigits: 1 });
			},
		},
		{
			key: "memory",
			label: <Trans>Peak memory</Trans>,
			read: ({ metrics }) => {
				const { peakMemoryBytes } = runMeasurements(metrics);
				return peakMemoryBytes === null ? null : formatBytes(peakMemoryBytes);
			},
		},
		{
			key: "time",
			label: <Trans context="how long a run took">Time</Trans>,
			read: ({ startedAt, finishedAt }) =>
				startedAt === null ? null : formatElapsed(startedAt, finishedAt ?? now),
		},
		{
			key: "started",
			label: <Trans>Started</Trans>,
			className: "text-muted-foreground",
			read: ({ startedAt }) =>
				startedAt === null ? null : formatCompactRelativeTime(startedAt, now),
		},
		{
			key: "cost",
			label: <Trans>Cost</Trans>,
			read: (run) => {
				const cost = costOf?.(run);
				return cost ? formatCurrency(cost.usd) : null;
			},
		},
	];

	return (
		<PaneSection title={<Trans>Recent runs</Trans>}>
			{shown.length === 0 ? (
				<p className="text-[13px]">
					<Trans>No runs here yet.</Trans>
				</p>
			) : (
				<MeasuredTable
					rows={shown}
					columns={columns}
					nameLabel={<Trans context="a training run">Run</Trans>}
					nameClassName="w-2/5 min-w-40 max-w-0"
					keyOf={({ id }) => id}
					renderName={(run) => (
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
					)}
				/>
			)}
		</PaneSection>
	);
}
