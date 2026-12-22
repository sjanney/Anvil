import { Trans, useLingui } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { Checkbox } from "@superset/ui/checkbox";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@superset/ui/table";
import { cn } from "@superset/ui/utils";
import { LuChevronRight } from "react-icons/lu";
import { AnvilRunStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunStatusBadge";
import { DATA_TABLE_HEAD_CELL } from "renderer/routes/_authenticated/_dashboard/components/DataTableHeader";
import { headlineMetric, metricLabel } from "../../../../utils/runMetrics";
import type { TrainingRunRow } from "../../types";

interface TrainingRunsTableProps {
	runs: TrainingRunRow[];
	bestIds: ReadonlySet<string>;
	projectNames: ReadonlyMap<string, string>;
	now: number;
	onOpenRun: (runId: string) => void;
	selectedIds: ReadonlySet<string>;
	onToggleSelected: (runId: string) => void;
}

export function TrainingRunsTable({
	runs,
	bestIds,
	projectNames,
	now,
	onOpenRun,
	selectedIds,
	onToggleSelected,
}: TrainingRunsTableProps) {
	const { t } = useLingui();
	const { formatCompactRelativeTime, formatNumber } = useFormat();
	return (
		<div className="overflow-hidden rounded-xl border border-border bg-card">
			<Table className="min-w-[600px] table-fixed">
				<TableHeader className="[&_tr]:border-border">
					<TableRow className="bg-muted/35 hover:bg-muted/35">
						<TableHead className="w-10 pl-4">
							<span className="sr-only">
								<Trans>Select</Trans>
							</span>
						</TableHead>
						<TableHead className={`${DATA_TABLE_HEAD_CELL} w-[34%]`}>
							<Trans>Run</Trans>
						</TableHead>
						<TableHead
							className={`${DATA_TABLE_HEAD_CELL} w-[18%] @min-[820px]:w-[13%]`}
						>
							<Trans>Status</Trans>
						</TableHead>
						<TableHead className={`${DATA_TABLE_HEAD_CELL} w-[17%]`}>
							<Trans>Result</Trans>
						</TableHead>
						<TableHead
							className={`${DATA_TABLE_HEAD_CELL} hidden w-[16%] @min-[820px]:table-cell`}
						>
							<Trans>Project</Trans>
						</TableHead>
						<TableHead
							className={`${DATA_TABLE_HEAD_CELL} w-[13%] @min-[820px]:w-[10%]`}
						>
							<Trans>Started</Trans>
						</TableHead>
						<TableHead
							className={`${DATA_TABLE_HEAD_CELL} w-[13%] pr-4 @min-[820px]:w-[10%]`}
						>
							<Trans>Duration</Trans>
						</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{runs.map((run) => {
						const result = headlineMetric(run.metrics);
						return (
							<TableRow
								key={run.id}
								onClick={() => onOpenRun(run.id)}
								className={cn(
									"group cursor-pointer border-border/50 hover:bg-accent/50",
									selectedIds.has(run.id) && "bg-[var(--anvil-air)]",
								)}
							>
								<TableCell
									className="py-3 pl-4"
									onClick={(event) => event.stopPropagation()}
								>
									<Checkbox
										checked={selectedIds.has(run.id)}
										onCheckedChange={() => onToggleSelected(run.id)}
										aria-label={t({
											message: `Select ${run.spec.name}`,
										})}
									/>
								</TableCell>
								<TableCell className="py-3">
									<button
										type="button"
										onClick={(event) => {
											event.stopPropagation();
											onOpenRun(run.id);
										}}
										className="flex w-full min-w-0 items-center justify-between gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
									>
										<span className="block min-w-0">
											<span className="block truncate font-medium text-sm">
												{run.spec.name}
											</span>
											{run.configuration?.model && (
												<span
													className="block truncate text-muted-foreground text-xs"
													title={run.configuration.model}
												>
													{run.configuration.model}
												</span>
											)}
										</span>
										<LuChevronRight
											aria-hidden
											className="size-3.5 shrink-0 text-muted-foreground opacity-50 transition-[opacity,transform] group-hover:translate-x-0.5 group-hover:opacity-100 motion-reduce:transition-none"
										/>
									</button>
								</TableCell>
								<TableCell className="py-3">
									<AnvilRunStatusBadge status={run.status} />
								</TableCell>
								<TableCell className="py-3 text-sm">
									{result ? (
										<>
											<span className="flex items-baseline gap-2 tabular-nums">
												{formatNumber(result.value, {
													maximumSignificantDigits: 4,
												})}
												{bestIds.has(run.id) && (
													<span className="text-emerald-700 dark:text-emerald-400 text-xs">
														<Trans>Best</Trans>
													</span>
												)}
											</span>
											<span
												className="block truncate text-muted-foreground text-xs"
												title={result.key}
											>
												{metricLabel(result.key)}
											</span>
										</>
									) : (
										<span className="text-muted-foreground">—</span>
									)}
								</TableCell>
								<TableCell className="hidden truncate py-3 text-muted-foreground text-sm @min-[820px]:table-cell">
									{projectNames.get(run.projectId) ?? "—"}
								</TableCell>
								<TableCell className="py-3 text-muted-foreground text-sm tabular-nums">
									{run.startedAt
										? formatCompactRelativeTime(run.startedAt, now)
										: "—"}
								</TableCell>
								<TableCell className="py-3 pr-4 text-muted-foreground text-sm tabular-nums">
									{run.startedAt
										? formatElapsed(run.startedAt, run.finishedAt ?? now)
										: "—"}
								</TableCell>
							</TableRow>
						);
					})}
				</TableBody>
			</Table>
		</div>
	);
}
