import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { LuFlaskConical, LuMessageSquarePlus } from "react-icons/lu";
import { useNow } from "renderer/hooks/useNow";
import { useOpenNewSession } from "renderer/hooks/useOpenNewWorkspace";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";
import { AnvilSectionIntro } from "../components/AnvilSectionIntro";
import { PageHeader } from "../components/PageHeader";
import { TrainingTemplates } from "../components/TrainingTemplates";
import { useAnvilRun } from "../hooks/useAnvilRun";
import { TrainingStatCards } from "../training/components/TrainingRunsView/components/TrainingStatCards";
import { useTrainingRuns } from "../training/hooks/useTrainingRuns";
import { HomeRunCharts } from "./components/HomeRunCharts";
import { HomeRunInspector } from "./components/HomeRunInspector";
import { ModelResources } from "./components/ModelResources";
import { PopularModels } from "./components/PopularModels";
import { RecentTrainingRuns } from "./components/RecentTrainingRuns";

export const Route = createFileRoute("/_authenticated/_dashboard/home/")({
	component: AnvilHome,
});

function AnvilHome() {
	const navigate = useNavigate();
	const now = useNow(60_000);
	const openNewSession = useOpenNewSession();
	const training = useTrainingRuns();
	const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
	const runs = training.runs.toSorted((a, b) => b.createdAt - a.createdAt);
	const selected =
		runs.find(({ id }) => id === selectedRunId) ??
		runs.find(
			({ status }) =>
				status === "running" || status === "canceling" || status === "queued",
		) ??
		runs[0];
	const runId = selected?.id ?? null;
	const inspected = useAnvilRun(runId);
	const startChat = (prompt?: string) => {
		const draft = useNewWorkspaceDraftStore.getState();
		draft.resetDraft();
		if (prompt)
			draft.updateDraft({ promptDraft: [{ type: "text", text: prompt }] });
		openNewSession();
	};

	return (
		<div className="flex min-h-0 w-full flex-1 flex-col">
			<PageHeader className="h-8" />
			<main className="@container min-h-0 flex-1 overflow-y-auto">
				<div className="anvil-page grid gap-5 pt-1 pb-8">
					<AnvilSectionIntro
						title={<Trans>Activity</Trans>}
						actions={
							<div className="flex flex-wrap gap-2">
								<Button
									size="sm"
									asChild
									variant="outline"
									className="rounded-full"
								>
									<Link to="/training" search={{ newRun: true }}>
										<LuFlaskConical aria-hidden />
										<Trans>New run</Trans>
									</Link>
								</Button>
								<Button
									size="sm"
									className="rounded-full"
									onClick={() => startChat()}
								>
									<LuMessageSquarePlus aria-hidden />
									<Trans>New chat</Trans>
								</Button>
							</div>
						}
					/>
					{training.isLoading ? (
						<Skeleton className="h-20 rounded-xl" />
					) : (
						!training.error && (
							<TrainingStatCards
								running={
									runs.filter(
										({ status }) =>
											status === "running" || status === "canceling",
									).length
								}
								queued={runs.filter(({ status }) => status === "queued").length}
								succeeded={
									runs.filter(({ status }) => status === "succeeded").length
								}
								failed={runs.filter(({ status }) => status === "failed").length}
							/>
						)
					)}
					<div className="grid items-stretch gap-4 @min-[1060px]:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
						<div className="flex min-w-0 flex-col gap-4">
							{!training.error && (
								<HomeRunCharts runs={runs} run={inspected.run} now={now} />
							)}
							{runId && selectedRunId && (
								<HomeRunInspector
									key={runId}
									run={inspected.run}
									isLoading={inspected.isLoading}
									runs={runs}
									onSelectRun={setSelectedRunId}
									onCompare={(ids) =>
										void navigate({
											to: "/training/compare",
											search: { runs: ids.join(",") },
										})
									}
									onOpen={() =>
										void navigate({ to: "/training/$runId", params: { runId } })
									}
								/>
							)}
						</div>
						<RecentTrainingRuns
							runs={runs}
							isLoading={training.isLoading}
							hasError={!!training.error}
							onOpenTraining={() => void navigate({ to: "/training" })}
							selectedRunId={selectedRunId}
							onSelectRun={(id) =>
								setSelectedRunId((current) => (current === id ? null : id))
							}
						/>
					</div>
					<div className="grid items-start gap-4 border-border border-t pt-5 @min-[1060px]:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
						<PopularModels />
						<div className="min-w-0 space-y-5">
							<TrainingTemplates onSelect={startChat} />
							<ModelResources />
						</div>
					</div>
				</div>
			</main>
		</div>
	);
}
