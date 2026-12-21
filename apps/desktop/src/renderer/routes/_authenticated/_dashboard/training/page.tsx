import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useNow } from "renderer/hooks/useNow";
import { useOpenNewSession } from "renderer/hooks/useOpenNewWorkspace";
import { useFolderFirstImport } from "renderer/routes/_authenticated/_dashboard/components/AddRepositoryModals/hooks/useFolderFirstImport";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";
import { AnvilRunProposalCard } from "../components/AnvilRunProposalCard";
import { NewRunDialog } from "./components/NewRunDialog";
import { TrainingRunsView } from "./components/TrainingRunsView";
import { TrainingWorkspace } from "./components/TrainingWorkspace";
import { TRAINING_AGENT_PROMPT } from "./constants";
import { useTrainingRuns } from "./hooks/useTrainingRuns";

const CLOCK_TICK_MS = 30_000;

export const Route = createFileRoute("/_authenticated/_dashboard/training/")({
	validateSearch: (
		search: Record<string, unknown>,
	): { newRun?: true; status?: "active"; projectId?: string } => ({
		newRun: search.newRun === true ? true : undefined,
		status: search.status === "active" ? "active" : undefined,
		projectId:
			typeof search.projectId === "string" ? search.projectId : undefined,
	}),
	component: TrainingPage,
});

function TrainingPage() {
	const navigate = useNavigate();
	const { t } = useLingui();
	const { newRun, status, projectId } = Route.useSearch();
	const [manualNewRun, setNewRunOpen] = useState(false);
	const isNewRunOpen = manualNewRun || newRun === true;
	const closeNewRun = () => {
		setNewRunOpen(false);
		if (newRun)
			void navigate({
				to: "/training",
				search: { status, projectId },
				replace: true,
			});
	};
	const {
		runs,
		proposals,
		projects,
		refreshProjects,
		isLoading,
		error,
		refetch,
		launch,
		compute,
		computeUnavailable,
	} = useTrainingRuns(isNewRunOpen, true);
	const folderImport = useFolderFirstImport({
		onError: (message) => toast.error(t`Import failed: ${message}`),
	});
	const openNewSession = useOpenNewSession();
	const now = useNow(CLOCK_TICK_MS);
	const projectNames = new Map(projects.map(({ id, name }) => [id, name]));

	const openRun = (runId: string) =>
		navigate({ to: "/training/$runId", params: { runId } });
	const askAgent = (prompt: string = TRAINING_AGENT_PROMPT) => {
		closeNewRun();
		const draft = useNewWorkspaceDraftStore.getState();
		draft.resetDraft();
		draft.updateDraft({ promptDraft: [{ type: "text", text: prompt }] });
		openNewSession();
	};

	return (
		<TrainingWorkspace>
			<TrainingRunsView
				key={`${status ?? "all"}:${projectId ?? ""}`}
				initialFilter={status}
				initialProjectId={projectId}
				proposals={
					proposals.length > 0 && (
						<section className="grid min-w-0 gap-3 @min-[860px]:grid-cols-2">
							{proposals.map((proposal) => (
								<AnvilRunProposalCard
									key={proposal.id}
									proposalId={proposal.id}
									projectName={projectNames.get(proposal.projectId)}
									showRun={false}
								/>
							))}
						</section>
					)
				}
				runs={runs}
				projectNames={projectNames}
				now={now.getTime()}
				isLoading={isLoading}
				errorMessage={error ? errorMessage(error) : null}
				onRetry={refetch}
				onOpenRun={openRun}
				onNewRun={() => {
					launch.reset();
					setNewRunOpen(true);
				}}
				onAskAgent={askAgent}
				onCompare={(runIds) =>
					navigate({
						to: "/training/compare",
						search: { runs: runIds.join(",") },
					})
				}
			/>
			{isNewRunOpen && (
				<NewRunDialog
					open={isNewRunOpen}
					onOpenChange={(open) => {
						if (open) setNewRunOpen(true);
						else closeNewRun();
					}}
					projects={projects}
					compute={compute}
					guidedAvailable={!computeUnavailable}
					isLaunching={launch.isPending}
					launchError={launch.error ? errorMessage(launch.error) : null}
					onLaunch={(input) =>
						launch.mutate(input, {
							onSuccess: (run) => {
								setNewRunOpen(false);
								if (run) openRun(run.id);
							},
						})
					}
					onAskAgent={() => askAgent()}
					onAddProject={async () => {
						if (await folderImport.start()) refreshProjects();
					}}
				/>
			)}
		</TrainingWorkspace>
	);
}
