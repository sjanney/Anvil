import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { cn } from "@superset/ui/utils";
import {
	LuActivity,
	LuFlaskConical,
	LuFolderOpen,
	LuListFilter,
	LuPlus,
	LuSearch,
	LuSparkles,
} from "react-icons/lu";
import { PageHeader } from "../../../components/PageHeader";
import type { TrainingRunsFilter } from "../../types";
import type { RunFilter } from "../../utils/filterRuns";
import type { RunSort } from "../../utils/sortRuns";
import { RunSortMenu } from "./components/RunSortMenu";
import { SavedFilters } from "./components/SavedFilters";

const ALL = "all";

export function RunListHeader({
	filter,
	sort,
	metrics,
	projects,
	tags,
	onFilter,
	onSort,
	onNewRun,
	onNewExperiment,
	onOpenResult,
	onAskAgent,
}: {
	filter: RunFilter;
	sort: RunSort;
	/** The metrics that the runs can be sorted by. */
	metrics: readonly string[];
	projects: { id: string; name: string }[];
	tags: readonly string[];
	onFilter: (filter: RunFilter) => void;
	onSort: (sort: RunSort) => void;
	onNewRun: () => void;
	onNewExperiment: () => void;
	/** Opens a folder that another person exported. */
	onOpenResult: () => void;
	onAskAgent: () => void;
}) {
	const { t } = useLingui();
	const isFiltered =
		filter.status !== ALL || filter.projectId !== null || !!filter.tag;
	return (
		<PageHeader
			reservesWindowControls={false}
			className="border-border border-b"
			contentClassName="gap-1 pr-2 pl-3.5"
		>
			<LuSearch
				aria-hidden
				className="size-3.5 shrink-0 text-muted-foreground"
			/>
			<input
				type="search"
				value={filter.text}
				onChange={(event) => onFilter({ ...filter, text: event.target.value })}
				placeholder={t`Search runs`}
				aria-label={t`Search runs`}
				className="no-drag h-8 min-w-0 flex-1 bg-transparent px-1.5 text-[13px] outline-none placeholder:text-muted-foreground"
			/>
			<RunSortMenu sort={sort} metrics={metrics} onSort={onSort} />
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button
						variant="ghost"
						size="icon-xs"
						aria-label={t`Filter runs`}
						className={cn(
							"text-muted-foreground",
							isFiltered && "bg-fill-selected text-foreground",
						)}
					>
						<LuListFilter aria-hidden className="size-3.5" />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="w-52">
					<DropdownMenuRadioGroup
						value={filter.status}
						onValueChange={(status) =>
							onFilter({ ...filter, status: status as TrainingRunsFilter })
						}
					>
						<DropdownMenuRadioItem value="all">
							<Trans context="training runs">All</Trans>
						</DropdownMenuRadioItem>
						<DropdownMenuRadioItem value="active">
							<Trans context="training runs">Active</Trans>
						</DropdownMenuRadioItem>
						<DropdownMenuRadioItem value="finished">
							<Trans context="training runs">Completed</Trans>
						</DropdownMenuRadioItem>
						<DropdownMenuRadioItem value="failed">
							<Trans context="training runs">Failed or stopped</Trans>
						</DropdownMenuRadioItem>
						<DropdownMenuRadioItem value="archived">
							<Trans context="training runs">Archived</Trans>
						</DropdownMenuRadioItem>
					</DropdownMenuRadioGroup>
					<DropdownMenuSeparator />
					<DropdownMenuLabel className="font-normal text-muted-foreground text-xs">
						<Trans>Project</Trans>
					</DropdownMenuLabel>
					<DropdownMenuRadioGroup
						value={filter.projectId ?? ALL}
						onValueChange={(id) =>
							onFilter({ ...filter, projectId: id === ALL ? null : id })
						}
					>
						<DropdownMenuRadioItem value={ALL}>
							<Trans>All projects</Trans>
						</DropdownMenuRadioItem>
						{projects.map(({ id, name }) => (
							<DropdownMenuRadioItem key={id} value={id}>
								<span className="truncate">{name}</span>
							</DropdownMenuRadioItem>
						))}
					</DropdownMenuRadioGroup>
					{tags.length > 0 && (
						<>
							<DropdownMenuSeparator />
							<DropdownMenuLabel className="font-normal text-muted-foreground text-xs">
								<Trans context="training run">Tags</Trans>
							</DropdownMenuLabel>
							{tags.map((tag) => (
								<DropdownMenuCheckboxItem
									key={tag}
									checked={filter.tag === tag}
									onCheckedChange={(isOn) =>
										onFilter({ ...filter, tag: isOn ? tag : null })
									}
								>
									<span className="truncate">{tag}</span>
								</DropdownMenuCheckboxItem>
							))}
						</>
					)}
					<SavedFilters
						current={{ filter, sort }}
						projects={projects}
						onApply={(saved) => {
							onFilter(saved.filter);
							onSort(saved.sort);
						}}
					/>
				</DropdownMenuContent>
			</DropdownMenu>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button
						variant="ghost"
						size="icon-xs"
						aria-label={t`New`}
						className="text-muted-foreground"
					>
						<LuPlus aria-hidden className="size-4" />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuItem onSelect={onNewRun}>
						<LuActivity aria-hidden />
						<Trans>New run</Trans>
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={onNewExperiment}>
						<LuFlaskConical aria-hidden />
						<Trans>New experiment</Trans>
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={onAskAgent}>
						<LuSparkles aria-hidden />
						<Trans>Create with AI</Trans>
					</DropdownMenuItem>
					<DropdownMenuSeparator />
					<DropdownMenuItem onSelect={onOpenResult}>
						<LuFolderOpen aria-hidden />
						<Trans>Open result</Trans>
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</PageHeader>
	);
}
