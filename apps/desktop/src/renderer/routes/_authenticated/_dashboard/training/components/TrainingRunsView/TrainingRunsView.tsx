import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@superset/ui/empty";
import { Input } from "@superset/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { Skeleton } from "@superset/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@superset/ui/tabs";
import { type ReactNode, useState } from "react";
import {
	LuColumns2,
	LuFolder,
	LuPlus,
	LuRotateCw,
	LuSearch,
	LuSearchX,
	LuSparkles,
	LuTriangleAlert,
} from "react-icons/lu";
import { AnvilSectionIntro } from "../../../components/AnvilSectionIntro";
import type { RunWait } from "../../../hooks/useRunWaits";
import { bestRuns } from "../../utils/runMetrics";
import { TrainingEmptyState } from "./components/TrainingEmptyState";
import { TrainingRunsTable } from "./components/TrainingRunsTable";
import type { TrainingRunRow, TrainingRunsFilter } from "./types";

const TAB_CLASS =
	"h-8 px-3 data-[state=active]:bg-accent data-[state=active]:text-foreground data-[state=inactive]:text-muted-foreground";

const IN_FILTER: Record<TrainingRunsFilter, (run: TrainingRunRow) => boolean> =
	{
		all: () => true,
		active: (run) =>
			run.status === "queued" ||
			run.status === "running" ||
			run.status === "canceling",
		finished: (run) => run.status === "succeeded",
		failed: (run) =>
			run.status === "failed" ||
			run.status === "canceled" ||
			run.status === "interrupted",
	};

export interface TrainingRunsViewProps {
	runs: TrainingRunRow[];
	projectNames: ReadonlyMap<string, string>;
	now: number;
	isLoading: boolean;
	errorMessage: string | null;
	onRetry: () => void;
	onOpenRun: (runId: string) => void;
	onNewRun: () => void;
	onAskAgent: (prompt?: string) => void;
	onCompare: (runIds: string[]) => void;
	proposals?: ReactNode;
	waits?: ReadonlyMap<string, RunWait>;
	waitAction?: ReactNode;
	/** Goals by experiment id. Runs of one experiment stay together. */
	experiments?: ReadonlyMap<string, string>;
	onOpenExperiment?: (experimentId: string) => void;
	/** Set when this machine has older runs than the ones shown. */
	onLoadMore?: () => void;
	initialFilter?: TrainingRunsFilter;
	initialProjectId?: string;
}

const MAX_COMPARED = 6;
const NONE: ReadonlyMap<string, never> = new Map<string, never>();

export function TrainingRunsView({
	runs,
	projectNames,
	now,
	isLoading,
	errorMessage,
	onRetry,
	onOpenRun,
	onNewRun,
	onAskAgent,
	onCompare,
	proposals,
	waits = NONE,
	waitAction,
	experiments = NONE,
	onOpenExperiment = () => {},
	onLoadMore,
	initialFilter = "all",
	initialProjectId,
}: TrainingRunsViewProps) {
	const { t } = useLingui();
	const [filter, setFilter] = useState<TrainingRunsFilter>(initialFilter);
	const [search, setSearch] = useState("");
	const [projectId, setProjectId] = useState(initialProjectId ?? "all");
	const [selected, setSelected] = useState<string[]>([]);
	const toggleSelected = (runId: string) =>
		setSelected((current) =>
			current.includes(runId)
				? current.filter((id) => id !== runId)
				: [...current, runId].slice(-MAX_COMPARED),
		);
	const query = search.trim().toLowerCase();
	const projectRuns =
		projectId === "all"
			? runs
			: runs.filter((run) => run.projectId === projectId);
	const visible = projectRuns.filter(
		(run) =>
			IN_FILTER[filter](run) &&
			(!query ||
				run.spec.name.toLowerCase().includes(query) ||
				(projectNames.get(run.projectId) ?? "").toLowerCase().includes(query) ||
				(run.configuration?.model ?? "").toLowerCase().includes(query) ||
				[run.spec.command, ...run.spec.args]
					.join(" ")
					.toLowerCase()
					.includes(query)),
	);
	const hasRuns = runs.length > 0;
	const tabs: { value: TrainingRunsFilter; label: string }[] = [
		{ value: "all", label: t({ message: "All", context: "training runs" }) },
		{
			value: "active",
			label: t({ message: "Active", context: "training runs" }),
		},
		{
			value: "finished",
			label: t({ message: "Completed", context: "training runs" }),
		},
		{
			value: "failed",
			label: t({ message: "Failed or stopped", context: "training runs" }),
		},
	];

	return (
		<div className="flex min-w-0 flex-1 flex-col gap-4">
			<AnvilSectionIntro
				title={<Trans context="training section">Runs</Trans>}
				actions={
					<>
						{hasRuns && (
							<Button variant="outline" size="sm" onClick={() => onAskAgent()}>
								<LuSparkles aria-hidden />
								<Trans>Create with AI</Trans>
							</Button>
						)}
						<Button size="sm" onClick={onNewRun}>
							<LuPlus aria-hidden />
							<Trans>New run</Trans>
						</Button>
					</>
				}
			/>
			{proposals}

			{isLoading ? (
				<div className="mt-5 space-y-2">
					{["e", "f", "g"].map((key) => (
						<Skeleton key={key} className="h-12 w-full" />
					))}
				</div>
			) : errorMessage !== null ? (
				<Empty className="mt-5 rounded-xl border border-border py-16">
					<EmptyHeader>
						<EmptyMedia
							variant="icon"
							className="size-14 [&_svg:not([class*='size-'])]:size-7"
						>
							<LuTriangleAlert />
						</EmptyMedia>
						<EmptyTitle>
							<Trans>Couldn't load runs</Trans>
						</EmptyTitle>
						<EmptyDescription className="cursor-text select-text">
							{errorMessage}
						</EmptyDescription>
					</EmptyHeader>
					<Button variant="outline" size="sm" onClick={onRetry}>
						<LuRotateCw className="size-4" />
						<span>
							<Trans>Try again</Trans>
						</span>
					</Button>
				</Empty>
			) : !hasRuns ? (
				<TrainingEmptyState onAskAgent={onAskAgent} />
			) : (
				<>
					<div className="sticky top-0 z-10 min-w-0 rounded-xl border border-border bg-background">
						<div className="flex flex-wrap items-center gap-2 border-border border-b px-3 py-2.5">
							<div className="relative min-w-36 flex-1">
								<LuSearch
									aria-hidden
									className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-2.5 size-3.5 text-muted-foreground"
								/>
								<Input
									type="search"
									value={search}
									onChange={(event) => setSearch(event.target.value)}
									placeholder={t`Search runs`}
									aria-label={t`Search runs`}
									className="h-9 w-full rounded-lg border-transparent bg-muted/50 pl-8"
								/>
							</div>
							<Select value={projectId} onValueChange={setProjectId}>
								<SelectTrigger
									aria-label={t`Project`}
									className="min-w-0 max-w-52 rounded-lg"
								>
									<LuFolder aria-hidden className="size-3.5 shrink-0" />
									<SelectValue placeholder={t`Project`} />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="all">
										<Trans>All projects</Trans>
									</SelectItem>
									{projectId !== "all" && !projectNames.has(projectId) && (
										<SelectItem value={projectId}>
											<Trans>Project</Trans>
										</SelectItem>
									)}
									{[...projectNames].map(([id, name]) => (
										<SelectItem key={id} value={id}>
											{name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
							<Tabs
								value={filter}
								onValueChange={(value) =>
									setFilter(value as TrainingRunsFilter)
								}
							>
								<TabsList className="h-auto flex-wrap justify-start gap-1 bg-transparent p-0">
									{tabs.map((tab) => (
										<TabsTrigger
											key={tab.value}
											value={tab.value}
											className={TAB_CLASS}
										>
											<span>{tab.label}</span>
											<span className="ml-1 rounded-md bg-muted px-1.5 text-muted-foreground text-xs tabular-nums">
												{projectRuns.filter(IN_FILTER[tab.value]).length}
											</span>
										</TabsTrigger>
									))}
								</TabsList>
							</Tabs>
							<div className="flex flex-wrap items-center gap-2">
								{selected.length > 0 && (
									<div className="flex items-center gap-2 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-right-2 motion-safe:duration-200">
										<span className="text-muted-foreground text-xs">
											{selected.length < 2 ? (
												<Trans>Select another run to compare</Trans>
											) : (
												<Trans>{selected.length} runs selected</Trans>
											)}
										</span>
										<Button
											size="sm"
											variant="ghost"
											onClick={() => setSelected([])}
										>
											<Trans>Clear</Trans>
										</Button>
									</div>
								)}
								<Button
									size="sm"
									variant={selected.length >= 2 ? "default" : "outline"}
									disabled={selected.length < 2}
									onClick={() => onCompare(selected)}
								>
									<LuColumns2 aria-hidden className="size-3.5" />
									<Trans>Compare</Trans>
								</Button>
							</div>
						</div>
					</div>
					<div className="min-w-0">
						{visible.length > 0 ? (
							<TrainingRunsTable
								runs={visible}
								best={bestRuns(runs)}
								waits={waits}
								waitAction={waitAction}
								experiments={experiments}
								onOpenExperiment={onOpenExperiment}
								projectNames={projectNames}
								now={now}
								onOpenRun={onOpenRun}
								selectedIds={new Set(selected)}
								onToggleSelected={toggleSelected}
							/>
						) : (
							<Empty className="rounded-xl border border-border py-16">
								<EmptyHeader>
									<EmptyMedia
										variant="icon"
										className="size-14 [&_svg:not([class*='size-'])]:size-7"
									>
										<LuSearchX />
									</EmptyMedia>
									<EmptyTitle>
										<Trans>No matching runs</Trans>
									</EmptyTitle>
								</EmptyHeader>
							</Empty>
						)}
						{onLoadMore && (
							<div className="flex justify-center pt-4">
								<Button variant="outline" size="sm" onClick={onLoadMore}>
									<Trans>Load older runs</Trans>
								</Button>
							</div>
						)}
					</div>
				</>
			)}
		</div>
	);
}
