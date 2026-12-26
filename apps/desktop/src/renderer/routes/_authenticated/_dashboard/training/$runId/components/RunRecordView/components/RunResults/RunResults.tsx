import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { cn } from "@superset/ui/utils";
import { TABLE_CELL, TABLE_HEAD } from "../../../../../constants";
import { metricDirection } from "../../../../../utils/bestRunByMetric";
import {
	headlineMetric,
	isShare,
	metricFormat,
	metricLabel,
} from "../../../../../utils/runMetrics";

const CELL = cn(TABLE_CELL, "text-right tabular-nums");

/** Every reported number, next to the best one from earlier runs of the same script, model and data. */
export function RunResults({
	metrics,
	previousBests,
	shared,
}: {
	metrics: Record<string, number>;
	previousBests: Readonly<Record<string, number | null>>;
	/** The scores of the shared result that this run repeats. */
	shared?: Readonly<Record<string, number>> | null;
}) {
	const { formatNumber } = useFormat();
	const headline = headlineMetric(metrics)?.key;
	const rows = Object.entries(metrics).toSorted(
		([a], [b]) => Number(b === headline) - Number(a === headline),
	);
	const compared = shared ?? previousBests;
	const hasPrevious = rows.some(([key]) => compared[key] != null);
	const number = (key: string, value: number) =>
		formatNumber(value, metricFormat(key, value));
	return (
		<table className="w-full table-fixed text-[13px]">
			<thead>
				<tr>
					<th scope="col" className={cn(TABLE_HEAD, "w-2/5 text-left")}>
						<Trans>Result</Trans>
					</th>
					<th scope="col" className={cn(TABLE_HEAD, "text-right")}>
						<Trans>This run</Trans>
					</th>
					{hasPrevious && (
						<>
							<th scope="col" className={cn(TABLE_HEAD, "text-right")}>
								{shared ? (
									<Trans>Shared result</Trans>
								) : (
									<Trans>Best before</Trans>
								)}
							</th>
							<th scope="col" className={cn(TABLE_HEAD, "text-right")}>
								<Trans>Change</Trans>
							</th>
						</>
					)}
				</tr>
			</thead>
			<tbody>
				{rows.map(([key, value]) => {
					const before = compared[key] ?? null;
					const change = before === null ? null : value - before;
					const isBetter =
						change !== null &&
						change !== 0 &&
						metricDirection(key) === (change < 0 ? "lower" : "higher");
					return (
						<tr key={key}>
							<th
								scope="row"
								title={key}
								className="h-8 truncate border-border border-t text-left font-normal"
							>
								{metricLabel(key)}
							</th>
							<td
								title={formatNumber(value)}
								className={cn(CELL, key === headline && "font-medium")}
							>
								{number(key, value)}
							</td>
							{hasPrevious && (
								<>
									<td className={cn(CELL, "text-muted-foreground")}>
										{before === null ? "—" : number(key, before)}
									</td>
									<td
										className={cn(
											CELL,
											isBetter
												? "text-[var(--anvil-good)]"
												: "text-muted-foreground",
										)}
									>
										{change === null
											? "—"
											: formatNumber(change, {
													...(isShare(key) && { style: "percent" }),
													signDisplay: "exceptZero",
													maximumSignificantDigits: 2,
												})}
									</td>
								</>
							)}
						</tr>
					);
				})}
			</tbody>
		</table>
	);
}
