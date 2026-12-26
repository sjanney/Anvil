import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { Redirect } from "renderer/components/Redirect";
import { useNow } from "renderer/hooks/useNow";
import { WindowChromeScope } from "renderer/routes/_authenticated/_dashboard/components/WindowChromeScope";
import { useAnvilRun } from "renderer/routes/_authenticated/_dashboard/hooks/useAnvilRun";
import { useNeedsYou } from "renderer/routes/_authenticated/_dashboard/hooks/useNeedsYou";
import { useRunPlace } from "renderer/routes/_authenticated/_dashboard/hooks/useRunPlace";
import { useDismissedStore } from "renderer/routes/_authenticated/_dashboard/stores/dismissedStore";
import { ResizablePanel } from "renderer/screens/main/components/ResizablePanel";
import { useElementWidth } from "../../hooks/useElementWidth";
import { useExperiments } from "../../hooks/useExperiments";
import { useOpenResult } from "../../hooks/useOpenResult";
import { useRunCompare } from "../../hooks/useRunCompare";
import { RUNS_PAGE, useTrainingRuns } from "../../hooks/useTrainingRuns";
import { useWorkbenchLocation } from "../../hooks/useWorkbenchLocation";
import { RunAgentProvider } from "../../providers/RunAgentProvider";
import {
	AGENT_PANE_WIDTH,
	RUN_LIST_WIDTH,
	useWorkbenchStore,
} from "../../stores/workbenchStore";
import { filterRuns, type RunFilter } from "../../utils/filterRuns";
import { groupRuns } from "../../utils/groupRuns";
import { paneWidths } from "../../utils/paneWidths";
import { type RunSort, sortableMetrics, sortRuns } from "../../utils/sortRuns";
import { RetryNote } from "../RetryNote";
import { RunAgentPane } from "../RunAgentPane";
import { RunList } from "../RunList";
import { RunListHeader } from "../RunListHeader";
import { NewRunHost } from "./components/NewRunHost";
import { OpenResultHost } from "./components/OpenResultHost";
import { useRunSizes } from "./hooks/useRunSizes";
import { useWorkbenchAgent } from "./hooks/useWorkbenchAgent";

const CLOCK_TICK_MS = 30_000;

/** The runs list, the page of the open run, and the agent beside it. */
export function RunsWorkbench({ children }: { children: ReactNode }) {
	const navigate = useNavigate();
	const location = useWorkbenchLocation();
	const { ref, width } = useElementWidth<HTMLDivElement>();
	const store = useWorkbenchStore();
	const now = useNow(CLOCK_TICK_MS).getTime();
	const [limit, setLimit] = useState(RUNS_PAGE);
	const [isNewRunOpen, setNewRunOpen] = useState(false);

	const requested = `${location.status ?? ""}:${location.projectId ?? ""}`;
	const [appliedRequest, setAppliedRequest] = useState(":");
	const [filter, setFilter] = useState<RunFilter>({
		text: "",
		status: "all",
		projectId: null,
	});
	const [sort, setSort] = useState<RunSort>({ by: "date" });
	if (requested !== ":" && requested !== appliedRequest) {
		setAppliedRequest(requested);
		setFilter({
			text: "",
			status: location.status ?? "all",
			projectId: location.projectId ?? null,
		});
	}

	const {
		runs,
		projects,
		proposals,
		isLoading,
		error,
		isRetrying,
		hasProposalsLoaded,
	} = useTrainingRuns(false, true, limit);
	const experiments = useExperiments();
	const openResult = useOpenResult();
	const sizes = useRunSizes(sort.by === "size");
	const { items } = useNeedsYou();
	const { keys: dismissed, dismiss } = useDismissedStore();
	const { placeNameOf } = useRunPlace(runs);
	const { run } = useAnvilRun(location.runId);
	const projectNames = new Map(projects.map(({ id, name }) => [id, name]));
	const isFiltered =
		filter.text.trim() !== "" ||
		filter.status !== "all" ||
		filter.projectId !== null ||
		!!filter.tag;
	const matching = filterRuns(runs, filter, projectNames);
	const grouped = groupRuns(
		matching,
		(experiments.data ?? []).filter(
			({ projectId }) =>
				filter.projectId === null || filter.projectId === projectId,
		),
		now,
		dismissed,
	).filter(({ runs: members }) => !isFiltered || members.length > 0);
	// A sorted list is one list: a group in between would hide who is best.
	const groups =
		sort.by === "date" || matching.length === 0
			? grouped
			: [
					{
						kind: "sorted" as const,
						runs: sortRuns(
							matching.map((run) => ({ ...run, bytes: sizes.get(run.id) })),
							sort,
							now,
						),
					},
				];

	const query = filter.text.trim().toLowerCase();
	const waiting = items.filter(
		({ title, projectId }) =>
			(filter.status === "all" || filter.status === "active") &&
			!filter.tag &&
			(filter.projectId === null || filter.projectId === projectId) &&
			title.toLowerCase().includes(query),
	);

	const compare = useRunCompare({
		comparedIds: location.comparedIds,
		openRunId: location.runId,
	});
	const openExperiment = experiments.data?.find(
		({ id }) => id === location.experimentId,
	);
	const widths = paneWidths({
		available: width,
		list: store.listWidth,
		agent: store.agentWidth,
		isAgentOpen: store.isAgentOpen,
	});
	const agent = useWorkbenchAgent({
		pageKey: location.pathname + location.comparedIds.join(","),
		workspaceId:
			run?.provenance?.workspaceId ?? openExperiment?.workspaceId ?? null,
		run,
		experiment: openExperiment ?? null,
		comparedRuns: runs.filter(({ id }) => location.comparedIds.includes(id)),
		hasRoom: widths.hasAgentRoom,
	});

	const openRun = (runId: string) =>
		void navigate({
			to: "/training/$runId",
			params: { runId },
			replace: location.runId !== null,
		});
	const openExperimentPage = (experimentId: string) =>
		void navigate({
			to: "/training/experiments/$experimentId",
			params: { experimentId },
			replace: location.experimentId !== null,
		});
	const isEmpty =
		!isLoading &&
		runs.length === 0 &&
		groups.length === 0 &&
		items.length === 0;
	const showsList =
		!isEmpty && !error && (!widths.isNarrow || location.isIndex);
	const showsPage = !widths.isNarrow || !location.isIndex || !showsList;
	const landing =
		location.isIndex &&
		width !== null &&
		!widths.isNarrow &&
		!isFiltered &&
		// A plan that waits for approval is what to show first.
		hasProposalsLoaded &&
		proposals.length === 0 &&
		!location.newRun &&
		!location.resultFolder &&
		!isNewRunOpen
			? groups[0]
			: undefined;
	const landingRunId =
		landing && landing.kind !== "experiment" ? landing.runs[0]?.id : undefined;

	return (
		<RunAgentProvider agent={agent.context}>
			{landing?.kind === "experiment" ? (
				<Redirect
					replace
					to="/training/experiments/$experimentId"
					params={{ experimentId: landing.experiment.id }}
				/>
			) : (
				landingRunId && (
					<Redirect
						replace
						to="/training/$runId"
						params={{ runId: landingRunId }}
					/>
				)
			)}
			<div ref={ref} className="flex h-full min-h-0 w-full min-w-0 flex-1">
				{showsList && (
					<ResizablePanel
						disabled={widths.isNarrow}
						width={widths.list}
						onWidthChange={store.setListWidth}
						minWidth={RUN_LIST_WIDTH.min}
						maxWidth={RUN_LIST_WIDTH.max}
						handleSide="right"
						onDoubleClickHandle={() =>
							store.setListWidth(RUN_LIST_WIDTH.initial)
						}
						className="flex min-h-0 flex-col bg-background"
					>
						<RunListHeader
							filter={filter}
							projects={projects}
							sort={sort}
							metrics={sortableMetrics(runs)}
							tags={[
								...new Set(runs.flatMap(({ tags }) => tags ?? [])),
							].toSorted()}
							onFilter={setFilter}
							onSort={setSort}
							onNewRun={() => setNewRunOpen(true)}
							onNewExperiment={() =>
								void navigate({
									to: "/training/experiments",
									search: { new: true },
								})
							}
							onOpenResult={openResult}
							onAskAgent={agent.startTraining}
						/>
						{isRetrying && <RetryNote className="px-3.5 pt-2" />}
						<RunList
							items={waiting}
							openProposalId={location.proposalId}
							onOpenItem={(item) => {
								if (item.kind === "proposal")
									void navigate({
										to: "/training",
										search: { proposal: item.proposalId },
										replace: location.proposalId !== null,
									});
								else if (item.kind === "experiment")
									openExperimentPage(item.experimentId);
								else
									void navigate({
										to: "/training/teams",
										search: { id: item.teamId },
									});
							}}
							onDismiss={dismiss}
							groups={groups}
							sort={sort}
							placeNameOf={placeNameOf}
							isLoading={isLoading}
							now={now}
							openRunId={location.runId}
							openExperimentId={location.experimentId}
							comparedIds={compare.picked}
							onOpenRun={openRun}
							onOpenExperiment={openExperimentPage}
							onToggleCompare={compare.toggle}
							onClearCompare={compare.clear}
							onLoadMore={
								runs.length >= limit
									? () => setLimit(limit + RUNS_PAGE)
									: undefined
							}
						/>
					</ResizablePanel>
				)}
				{showsPage && (
					<WindowChromeScope enabled={!showsList}>
						<div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background">
							{children}
						</div>
					</WindowChromeScope>
				)}
				{widths.showsAgent && !isEmpty && !error && (
					<WindowChromeScope enabled={false}>
						<ResizablePanel
							width={widths.agent}
							onWidthChange={store.setAgentWidth}
							minWidth={AGENT_PANE_WIDTH.min}
							maxWidth={AGENT_PANE_WIDTH.max}
							handleSide="left"
							onDoubleClickHandle={() =>
								store.setAgentWidth(AGENT_PANE_WIDTH.initial)
							}
						>
							<RunAgentPane {...agent.pane} />
						</ResizablePanel>
					</WindowChromeScope>
				)}
			</div>
			<NewRunHost
				isOpen={
					isNewRunOpen ||
					// The settings of the run fill the form, so it waits for them.
					(location.newRun && (location.runId === null || !!run))
				}
				from={location.newRun ? run : null}
				dataset={location.dataset}
				model={location.model}
				defaultProjectId={
					filter.projectId ?? run?.projectId ?? runs[0]?.projectId
				}
				onOpenChange={(isOpen) => {
					setNewRunOpen(isOpen);
					if (isOpen || !location.newRun) return;
					if (location.runId === null)
						void navigate({ to: "/training", replace: true });
					else
						void navigate({
							to: "/training/$runId",
							params: { runId: location.runId },
							replace: true,
						});
				}}
				onStarted={openRun}
				onAskAgent={agent.startTraining}
			/>
			{location.resultFolder && (
				<OpenResultHost
					folder={location.resultFolder}
					projects={projects}
					defaultProjectId={filter.projectId ?? undefined}
					onClose={() => void navigate({ to: "/training", replace: true })}
					onStarted={openRun}
				/>
			)}
		</RunAgentProvider>
	);
}
