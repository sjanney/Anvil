import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { Link } from "@tanstack/react-router";
import {
	LuEllipsis,
	LuFolderOpen,
	LuListChecks,
	LuPlay,
	LuTrash2,
} from "react-icons/lu";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import type { RunRecord } from "../../../../../types";
import { validationAt } from "../../../../../utils/lossCurves";
import { metricFormat } from "../../../../../utils/runMetrics";

interface RunCheckpointsProps {
	run: RunRecord;
	isActive: boolean;
	onOpenFolder: (checkpoint: string) => void;
	onResume: (checkpoint: string) => void;
	onDelete: (checkpoint: string) => void;
}

export function RunCheckpoints({
	run,
	isActive,
	onOpenFolder,
	onResume,
	onDelete,
}: RunCheckpointsProps) {
	const { t } = useLingui();
	const { formatNumber, formatRelativeTime } = useFormat();
	const formatBytes = useFormatBytes();
	const details = new Map(
		run.progress?.checkpoints.map((entry) => [entry.name, entry]),
	);
	const checkpoints = run.artifacts.checkpoints
		.map((name) => ({
			name,
			entry: details.get(name),
			loss: validationAt(run.progress?.samples ?? [], name),
		}))
		.toSorted((a, b) => (b.entry?.updatedAt ?? 0) - (a.entry?.updatedAt ?? 0));
	const losses = checkpoints.flatMap(({ loss }) =>
		loss === null ? [] : [loss],
	);
	const best = losses.length > 1 ? Math.min(...losses) : null;
	return (
		<ul className="divide-y divide-border text-[13px]">
			{checkpoints.map(({ name, entry, loss }) => {
				const facts = [
					loss === null
						? null
						: t`Validation loss ${formatNumber(loss, metricFormat("loss", loss))}`,
					entry?.format === "adapter" && entry.baseModel
						? t`Adapter for ${entry.baseModel}`
						: null,
					entry?.sizeBytes == null ? null : formatBytes(entry.sizeBytes),
					entry && formatRelativeTime(entry.updatedAt),
				].filter(Boolean);
				return (
					<li
						key={name}
						className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 py-2"
					>
						<div className="min-w-40 flex-1">
							<p className="flex min-w-0 items-center gap-2">
								<span className="cursor-text select-text truncate font-mono text-xs">
									{name}
								</span>
								{loss !== null && loss === best && (
									<span className="shrink-0 rounded bg-fill-selected px-1.5 text-xs">
										<Trans>Best</Trans>
									</span>
								)}
							</p>
							<p className="truncate text-muted-foreground text-xs">
								{facts.join(" · ")}
							</p>
						</div>
						<div className="flex items-center gap-1">
							{entry?.format && !isActive && (
								<>
									<Button asChild variant="outline" size="xs">
										<Link
											to="/training/playground"
											search={{ run: run.id, checkpoint: name }}
										>
											<LuPlay aria-hidden />
											<Trans>Try it</Trans>
										</Link>
									</Button>
									<Button asChild variant="outline" size="xs">
										<Link
											to="/training/evals"
											search={{
												run: run.id,
												checkpoint: name,
												projectId: run.projectId,
											}}
										>
											<LuListChecks aria-hidden />
											<Trans>Evaluate</Trans>
										</Link>
									</Button>
								</>
							)}
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<Button
										type="button"
										size="icon-xs"
										variant="ghost"
										aria-label={t`More actions for ${name}`}
									>
										<LuEllipsis aria-hidden />
									</Button>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end">
									{!isActive && (
										<DropdownMenuItem onSelect={() => onResume(name)}>
											<LuPlay aria-hidden />
											<Trans>Resume from here</Trans>
										</DropdownMenuItem>
									)}
									<DropdownMenuItem onSelect={() => onOpenFolder(name)}>
										<LuFolderOpen aria-hidden />
										<Trans>Open folder</Trans>
									</DropdownMenuItem>
									{!isActive && (
										<DropdownMenuItem
											variant="destructive"
											onSelect={() => onDelete(name)}
										>
											<LuTrash2 aria-hidden />
											<Trans>Delete checkpoint</Trans>
										</DropdownMenuItem>
									)}
								</DropdownMenuContent>
							</DropdownMenu>
						</div>
					</li>
				);
			})}
		</ul>
	);
}
