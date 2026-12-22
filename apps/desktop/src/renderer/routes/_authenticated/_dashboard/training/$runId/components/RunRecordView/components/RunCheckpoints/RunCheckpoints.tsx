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
	LuMessageSquare,
	LuPackage,
	LuTrash2,
} from "react-icons/lu";
import { RecordSection } from "renderer/routes/_authenticated/_dashboard/components/RecordSection";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import type { RunRecord } from "../../../../../types";

interface RunCheckpointsProps {
	run: RunRecord;
	isActive: boolean;
	onOpenFolder: (checkpoint: string) => void;
	onDelete: (checkpoint: string) => void;
}

export function RunCheckpoints({
	run,
	isActive,
	onOpenFolder,
	onDelete,
}: RunCheckpointsProps) {
	const { t } = useLingui();
	const { formatRelativeTime } = useFormat();
	const formatBytes = useFormatBytes();
	const details = new Map(
		run.progress?.checkpoints.map((entry) => [entry.name, entry]),
	);
	const names = run.artifacts.checkpoints.toSorted(
		(a, b) =>
			(details.get(b)?.updatedAt ?? 0) - (details.get(a)?.updatedAt ?? 0),
	);
	if (names.length === 0) return null;
	return (
		<RecordSection
			title={<Trans>Checkpoints</Trans>}
			className="mt-6 max-w-none"
		>
			<ul className="divide-y divide-border rounded-lg border border-border bg-card">
				{names.map((name) => {
					const entry = details.get(name);
					const facts = [
						entry?.format === "adapter" && entry.baseModel
							? t`Adapter for ${entry.baseModel}`
							: null,
						entry?.sizeBytes == null ? null : formatBytes(entry.sizeBytes),
						entry && formatRelativeTime(entry.updatedAt),
					].filter(Boolean);
					return (
						<li
							key={name}
							className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5 text-sm motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-300"
						>
							<LuPackage
								aria-hidden
								className="size-4 shrink-0 text-muted-foreground"
							/>
							<div className="min-w-40 flex-1">
								<p className="cursor-text select-text truncate font-medium">
									{name}
								</p>
								<p className="truncate text-muted-foreground text-xs">
									{facts.join(" · ")}
								</p>
							</div>
							<div className="flex items-center gap-1">
								{entry?.format && !isActive && (
									<>
										<Button asChild variant="outline" size="sm">
											<Link
												to="/training/playground"
												search={{ run: run.id, checkpoint: name }}
											>
												<LuMessageSquare aria-hidden className="size-3.5" />
												<Trans>Try it</Trans>
											</Link>
										</Button>
										<Button asChild variant="outline" size="sm">
											<Link
												to="/training/evals"
												search={{
													run: run.id,
													checkpoint: name,
													projectId: run.projectId,
												}}
											>
												<LuListChecks aria-hidden className="size-3.5" />
												<Trans>Evaluate</Trans>
											</Link>
										</Button>
									</>
								)}
								<DropdownMenu>
									<DropdownMenuTrigger asChild>
										<Button
											type="button"
											size="icon-sm"
											variant="ghost"
											aria-label={t`More actions for ${name}`}
										>
											<LuEllipsis aria-hidden />
										</Button>
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end">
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
		</RecordSection>
	);
}
