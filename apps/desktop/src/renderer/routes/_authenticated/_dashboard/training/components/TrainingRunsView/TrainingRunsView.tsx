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
import { Skeleton } from "@superset/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@superset/ui/tabs";
import { useState } from "react";
import {
	LuColumns2,
	LuRotateCw,
	LuSearch,
	LuSearchX,
	LuTriangleAlert,
} from "react-icons/lu";
import { FeatureHeader } from "renderer/routes/_authenticated/_dashboard/components/FeatureHeader";
import { TrainingEmptyState } from "./components/TrainingEmptyState";
import { TrainingRunsTable } from "./components/TrainingRunsTable";
import { TrainingStatCards } from "./components/TrainingStatCards";
import type { TrainingRunRow, TrainingRunsFilter } from "./types";

const TAB_CLASS =
	"h-8 rounded-md px-3 data-[state=active]:bg-accent data-[state=active]:text-foreground data-[state=inactive]:text-muted-foreground";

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
	isAskingAgent: boolean;
	onRetry: () => void;
	onOpenRun: (runId: string) => void;
	onNewRun: () => void;
	onAskAgent: (prompt?: string) => void;
	onCompare: (runIds: string[]) => void;
}

const MAX_COMPARED = 6;

export function TrainingRunsView({
	runs,
	projectNames,
	now,
	isLoading,
	errorMessage,
	isAskingAgent,
	onRetry,
	onOpenRun,
	onNewRun,
	onAskAgent,
	onCompare,
}: TrainingRunsViewProps) {
	const { t } = useLingui();
	const [filter, setFilter] = useState<TrainingRunsFilter>("all");
	const [search, setSearch] = useState("");
	const [selected, setSelected] = useState<string[]>([]);
	const toggleSelected = (runId: string) =>
		setSelected((current) =>
			current.includes(runId)
				? current.filter((id) => id !== runId)
				: [...current, runId].slice(-MAX_COMPARED),
		);
	const query = search.trim().toLowerCase();
	const visible = runs.filter(
		(run) =>
			IN_FILTER[filter](run) &&
			(!query ||
				run.spec.name.toLowerCase().includes(query) ||
				[run.spec.command, ...run.spec.args]
					.join(" ")
					.toLowerCase()
					.includes(query)),
	);
	const count = (status: TrainingRunRow["status"]) =>
		runs.filter((run) => run.status === status).length;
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
		<div className="mx-auto flex min-h-full w-full max-w-5xl flex-col px-8 pt-4 pb-12">
			<FeatureHeader
				title={<Trans>Training runs</Trans>}
				onCreate={() => onAskAgent()}
				isCreating={isAskingAgent}
				showCreate={hasRuns}
				createDescription={<Trans>Describe what to train to your agent</Trans>}
				primaryAction={{
					label: <Trans>New run</Trans>,
					onSelect: onNewRun,
					disabled: false,
				}}
			/>

			{isLoading ? (
				<div className="mt-5 space-y-2">
					<div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
						{["a", "b", "c", "d"].map((key) => (
							<Skeleton key={key} className="h-[62px] w-full" />
						))}
					</div>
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
							<Trans>Couldn't load training runs</Trans>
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
				<div className="flex flex-1 flex-col py-6">
					<TrainingEmptyState
						onAskAgent={onAskAgent}
						isAskingAgent={isAskingAgent}
						onNewRun={onNewRun}
					/>
				</div>
			) : (
				<>
					<div className="mt-5">
						<TrainingStatCards
							running={count("running") + count("canceling")}
							queued={count("queued")}
							succeeded={count("succeeded")}
							failed={count("failed")}
						/>
					</div>
					<div className="mt-6 flex items-center justify-between gap-2">
						<Tabs
							value={filter}
							onValueChange={(value) => setFilter(value as TrainingRunsFilter)}
						>
							<TabsList className="h-8 gap-1 bg-transparent p-0">
								{tabs.map((tab) => (
									<TabsTrigger
										key={tab.value}
										value={tab.value}
										className={TAB_CLASS}
									>
										<span className="text-sm">{tab.label}</span>
										<span className="ml-1 text-muted-foreground text-xs tabular-nums">
											{runs.filter(IN_FILTER[tab.value]).length}
										</span>
									</TabsTrigger>
								))}
							</TabsList>
						</Tabs>
						<div className="relative">
							<LuSearch className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-2.5 size-3.5 text-muted-foreground" />
							<Input
								value={search}
								onChange={(event) => setSearch(event.target.value)}
								placeholder={t({ message: "Search" })}
								aria-label={t({ message: "Search training runs" })}
								className="h-8 w-44 pl-8"
							/>
						</div>
					</div>
					{selected.length > 0 && (
						<div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 py-1.5 pr-1.5 pl-3.5">
							<span className="text-muted-foreground text-sm">
								{selected.length < 2 ? (
									<Trans>Select another run to compare</Trans>
								) : (
									<Trans>{selected.length} runs selected</Trans>
								)}
							</span>
							<div className="flex items-center gap-1">
								<Button
									size="sm"
									variant="ghost"
									className="text-muted-foreground"
									onClick={() => setSelected([])}
								>
									<Trans>Clear</Trans>
								</Button>
								<Button
									size="sm"
									disabled={selected.length < 2}
									onClick={() => onCompare(selected)}
								>
									<LuColumns2 className="size-3.5" />
									<Trans>Compare</Trans>
								</Button>
							</div>
						</div>
					)}
					<div className="mt-3">
						{visible.length > 0 ? (
							<TrainingRunsTable
								runs={visible}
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
					</div>
				</>
			)}
		</div>
	);
}
