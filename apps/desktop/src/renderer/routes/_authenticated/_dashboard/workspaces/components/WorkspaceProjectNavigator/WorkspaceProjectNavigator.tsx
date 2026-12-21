import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { cn } from "@superset/ui/utils";
import { LuFolderOpen, LuLayers } from "react-icons/lu";
import { RecentRunLinks } from "../../../components/RecentRunLinks";
import type { WorkspaceProjectOption } from "../../hooks/useAccessibleWorkspaces";
import { useWorkspacesFilterStore } from "../../stores/workspacesFilterStore";
import { WorkspaceProjectIcon } from "../WorkspaceProjectIcon";

export function WorkspaceProjectNavigator({
	projects,
}: {
	projects: WorkspaceProjectOption[];
}) {
	const selected = useWorkspacesFilterStore((state) => state.projectFilters);
	const setProjectFilters = useWorkspacesFilterStore(
		(state) => state.setProjectFilters,
	);
	const { formatNumber } = useFormat();

	return (
		<aside className="hidden min-h-0 min-w-0 space-y-3 overflow-y-auto @min-[980px]:block">
			<div className="overflow-hidden rounded-xl border border-border bg-card">
				<h2 className="flex items-center gap-2 border-border border-b px-3.5 py-3 font-medium text-sm">
					<LuFolderOpen
						aria-hidden
						className="size-4 text-[var(--anvil-ink-blue)]"
					/>
					<Trans>Repositories</Trans>
				</h2>
				<div className="space-y-1 p-2">
					<button
						type="button"
						aria-pressed={selected.length === 0}
						className={cn(
							"flex w-full items-center gap-2 rounded-lg p-2 text-left text-sm hover:bg-fill-hover",
							!selected.length && "bg-[var(--anvil-selected)]",
						)}
						onClick={() => setProjectFilters([])}
					>
						<LuLayers
							aria-hidden
							className="size-4 shrink-0 text-muted-foreground"
						/>
						<Trans>All projects</Trans>
					</button>
					{projects.map(({ projectId, projectName, iconUrl, count }) => (
						<button
							type="button"
							key={projectId}
							aria-pressed={selected.includes(projectId)}
							className={cn(
								"flex w-full items-center gap-2 rounded-lg p-2 text-left text-sm hover:bg-fill-hover",
								selected.includes(projectId) && "bg-[var(--anvil-selected)]",
							)}
							onClick={() => setProjectFilters([projectId])}
						>
							<WorkspaceProjectIcon
								projectName={projectName}
								iconUrl={iconUrl}
								size="sm"
								className="size-5"
							/>
							<span className="min-w-0 flex-1 truncate">{projectName}</span>
							<span className="shrink-0 text-muted-foreground text-xs tabular-nums">
								{formatNumber(count)}
							</span>
						</button>
					))}
				</div>
			</div>
			<RecentRunLinks projectIds={selected} />
		</aside>
	);
}
