import { Plural, Trans, useLingui } from "@lingui/react/macro";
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
import { Fragment, type ReactNode } from "react";
import { LuChevronRight, LuFlaskConical } from "react-icons/lu";
import { AnvilRunStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunStatusBadge";
import { AnvilRunWait } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunWait";
import { DATA_TABLE_HEAD_CELL } from "renderer/routes/_authenticated/_dashboard/components/DataTableHeader";
import type { RunWait } from "../../../../../hooks/useRunWaits";
import {
	headlineMetric,
	metricFormat,
	metricLabel,
} from "../../../../utils/runMetrics";
import type { TrainingRunRow } from "../../types";
import { groupByExperiment } from "../../utils/groupByExperiment";

interface TrainingRunsTableProps {
	runs: TrainingRunRow[];
	best: ReadonlyMap<string, string | null>;
	waits: ReadonlyMap<string, RunWait>;
	waitAction?: ReactNode;
	/** Goals by experiment id. */
	experiments: ReadonlyMap<string, string>;
	onOpenExperiment: (experimentId: string) => void;
	projectNames: ReadonlyMap<string, string>;
	now: number;
	onOpenRun: (runId: string) => void;
	selectedIds: ReadonlySet<string>;
	onToggleSelected: (runId: string) => void;
}

export function TrainingRunsTable({
	runs,
	best,
	waits,
	waitAction,
	experiments,
	onOpenExperiment,
	projectNames,
	now,
	onOpenRun,
	selectedIds,
	onToggleSelected,
}: TrainingRunsTableProps) {
	const { t } = useLingui();
	const { formatCompactRelativeTime, formatNumber } = useFormat();
	const bestLabel = (runId: string) => {
		const script = best.get(runId);
		return script ? <Trans>Best of {script}</Trans> : <Trans>Best</Trans>;
	};
	const row = (run: TrainingRunRow, isGrouped: boolean) => {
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
				<TableCell className={cn("py-3", isGrouped && "pl-6")}>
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
							{run.spec.seed !== undefined && (
								<span className="block truncate text-muted-foreground text-xs tabular-nums">
									<Trans>Seed {formatNumber(run.spec.seed)}</Trans>
								</span>
							)}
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
					{run.status === "queued" && (
						<div className="mt-1.5 whitespace-normal text-muted-foreground text-xs">
							<AnvilRunWait wait={waits.get(run.id)} action={waitAction} />
						</div>
					)}
				</TableCell>
				<TableCell className="py-3 text-sm">
					{result ? (
						<>
							<span className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
								{formatNumber(
									result.value,
									metricFormat(result.key, result.value),
								)}
								{best.has(run.id) && (
									<span className="min-w-0 truncate text-emerald-700 text-xs dark:text-emerald-400">
										{bestLabel(run.id)}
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
					{run.startedAt ? formatCompactRelativeTime(run.startedAt, now) : "—"}
				</TableCell>
				<TableCell className="py-3 pr-4 text-muted-foreground text-sm tabular-nums">
					{run.startedAt
						? formatElapsed(run.startedAt, run.finishedAt ?? now)
						: "—"}
				</TableCell>
			</TableRow>
		);
	};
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
					{groupByExperiment(runs, experiments).map((group) =>
						group.experimentId ? (
							<Fragment key={group.experimentId}>
								<TableRow className="border-border/50 bg-muted/35 hover:bg-muted/35">
									<TableCell colSpan={7} className="px-4 py-2">
										<button
											type="button"
											onClick={() => onOpenExperiment(group.experimentId ?? "")}
											className="flex max-w-full min-w-0 items-center gap-2 text-left text-xs hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
										>
											<LuFlaskConical
												aria-hidden
												className="size-3.5 shrink-0 text-muted-foreground"
											/>
											<span className="truncate font-medium">{group.goal}</span>
											<span className="shrink-0 text-muted-foreground tabular-nums">
												<Plural
													value={group.runs.length}
													one="# run"
													other="# runs"
												/>
											</span>
										</button>
									</TableCell>
								</TableRow>
								{group.runs.map((run) => row(run, true))}
							</Fragment>
						) : (
							group.runs.map((run) => row(run, false))
						),
					)}
				</TableBody>
			</Table>
		</div>
	);
}
