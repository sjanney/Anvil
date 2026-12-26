import { newestFirst } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { cn } from "@superset/ui/utils";
import { Link } from "@tanstack/react-router";
import {
	LuEllipsis,
	LuFolderOpen,
	LuListChecks,
	LuPin,
	LuPinOff,
	LuPlay,
	LuTrash2,
} from "react-icons/lu";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import { ROW_RULE } from "../../../../../constants";
import type { RunRecord } from "../../../../../types";
import { validationAt } from "../../../../../utils/lossCurves";
import { metricFormat } from "../../../../../utils/runMetrics";

interface RunCheckpointsProps {
	run: RunRecord;
	isActive: boolean;
	onOpenFolder: (checkpoint: string) => void;
	onResume: (checkpoint: string) => void;
	onDelete: (checkpoint: string) => void;
	onKeep?: (checkpoint: string, keep: boolean) => void;
}

export function RunCheckpoints({
	run,
	isActive,
	onOpenFolder,
	onResume,
	onDelete,
	onKeep,
}: RunCheckpointsProps) {
	const { t } = useLingui();
	const { formatNumber, formatRelativeTime } = useFormat();
	const formatBytes = useFormatBytes();
	const details = new Map(
		run.progress?.checkpoints.map((entry) => [entry.name, entry]),
	);
	const checkpoints = newestFirst(
		run.artifacts.checkpoints.map((name) => {
			const entry = details.get(name);
			return {
				name,
				entry,
				step: entry?.step,
				updatedAt: entry?.updatedAt ?? 0,
				loss:
					entry?.validationLoss ??
					validationAt(run.progress?.samples ?? [], name),
			};
		}),
	);
	const losses = checkpoints.flatMap(({ loss }) =>
		loss === null ? [] : [loss],
	);
	// The host marks the best one. An older host does not.
	const marked = checkpoints.some(({ entry }) => entry?.best);
	const lowest = losses.length > 1 ? Math.min(...losses) : null;
	return (
		<ul className="-mx-3 -mt-2 text-[13px]">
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
						className={cn(
							ROW_RULE,
							"flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2",
						)}
					>
						<div className="min-w-40 flex-1">
							<p className="flex min-w-0 items-center gap-2">
								<span className="cursor-text select-text truncate font-mono text-xs">
									{name}
								</span>
								{(marked
									? entry?.best && checkpoints.length > 1
									: loss !== null && loss === lowest) && (
									<span className="shrink-0 rounded bg-fill-selected px-1.5 text-xs">
										<Trans>Best</Trans>
									</span>
								)}
								{entry?.kept && (
									<span className="shrink-0 rounded bg-fill-selected px-1.5 text-xs">
										<Trans>Kept</Trans>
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
									{onKeep && (
										<DropdownMenuItem
											onSelect={() => onKeep(name, !entry?.kept)}
										>
											{entry?.kept ? (
												<>
													<LuPinOff aria-hidden />
													<Trans>Stop keeping</Trans>
												</>
											) : (
												<>
													<LuPin aria-hidden />
													<Trans>Always keep</Trans>
												</>
											)}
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
