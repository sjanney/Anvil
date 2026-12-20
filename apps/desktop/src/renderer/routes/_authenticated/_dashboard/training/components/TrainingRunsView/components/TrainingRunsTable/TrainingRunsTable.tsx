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
import { AnvilRunStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunStatusBadge";
import { DATA_TABLE_HEAD_CELL } from "renderer/routes/_authenticated/_dashboard/components/DataTableHeader";
import type { TrainingRunRow } from "../../types";

interface TrainingRunsTableProps {
	runs: TrainingRunRow[];
	projectNames: ReadonlyMap<string, string>;
	now: number;
	onOpenRun: (runId: string) => void;
	selectedIds: ReadonlySet<string>;
	onToggleSelected: (runId: string) => void;
}

export function TrainingRunsTable({
	runs,
	projectNames,
	now,
	onOpenRun,
	selectedIds,
	onToggleSelected,
}: TrainingRunsTableProps) {
	const { t } = useLingui();
	const { formatCompactRelativeTime } = useFormat();
	return (
		<div className="rounded-xl border border-border">
			<Table className="table-fixed">
				<TableHeader className="[&_tr]:border-border">
					<TableRow className="hover:bg-transparent">
						<TableHead className="w-10 pl-4">
							<span className="sr-only">
								<Trans>Select</Trans>
							</span>
						</TableHead>
						<TableHead className={`${DATA_TABLE_HEAD_CELL} w-[40%]`}>
							<Trans>Run</Trans>
						</TableHead>
						<TableHead className={`${DATA_TABLE_HEAD_CELL} w-[16%]`}>
							<Trans>Status</Trans>
						</TableHead>
						<TableHead className={`${DATA_TABLE_HEAD_CELL} w-[16%]`}>
							<Trans>Project</Trans>
						</TableHead>
						<TableHead className={`${DATA_TABLE_HEAD_CELL} w-[12%]`}>
							<Trans>Started</Trans>
						</TableHead>
						<TableHead className={`${DATA_TABLE_HEAD_CELL} w-[12%] pr-4`}>
							<Trans>Duration</Trans>
						</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{runs.map((run) => {
						const command = [run.spec.command, ...run.spec.args].join(" ");
						return (
							<TableRow
								key={run.id}
								onClick={() => onOpenRun(run.id)}
								className="cursor-pointer border-border/50 hover:bg-accent/40"
							>
								<TableCell
									className="py-2.5 pl-4"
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
								<TableCell className="py-2.5">
									<button
										type="button"
										onClick={(event) => {
											event.stopPropagation();
											onOpenRun(run.id);
										}}
										className="block w-full min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
									>
										<span className="block truncate font-medium text-sm">
											{run.spec.name}
										</span>
										<span
											className="block truncate font-mono text-muted-foreground text-xs"
											title={command}
										>
											{command}
										</span>
									</button>
								</TableCell>
								<TableCell className="py-2.5">
									<AnvilRunStatusBadge status={run.status} />
								</TableCell>
								<TableCell className="truncate py-2.5 text-muted-foreground text-sm">
									{projectNames.get(run.projectId) ?? "—"}
								</TableCell>
								<TableCell className="py-2.5 text-muted-foreground text-sm tabular-nums">
									{formatCompactRelativeTime(
										run.startedAt ?? run.createdAt,
										now,
									)}
								</TableCell>
								<TableCell className="py-2.5 pr-4 text-muted-foreground text-sm tabular-nums">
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
