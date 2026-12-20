import { errorMessage } from "@superset/i18n/errors";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useCreateAgentSession } from "renderer/hooks/useCreateAgentSession";
import { useNow } from "renderer/hooks/useNow";
import { PageHeader } from "renderer/routes/_authenticated/_dashboard/components/PageHeader";
import { NewRunDialog } from "./components/NewRunDialog";
import { TrainingRunsView } from "./components/TrainingRunsView";
import { TRAINING_AGENT_PROMPT } from "./constants";
import { useTrainingRuns } from "./hooks/useTrainingRuns";

const CLOCK_TICK_MS = 30_000;

export const Route = createFileRoute("/_authenticated/_dashboard/training/")({
	component: TrainingPage,
});

function TrainingPage() {
	const navigate = useNavigate();
	const { runs, projects, isLoading, error, refetch, launch } =
		useTrainingRuns();
	const { createSession, isPending: isAskingAgent } = useCreateAgentSession();
	const [isNewRunOpen, setNewRunOpen] = useState(false);
	const now = useNow(CLOCK_TICK_MS);
	const projectNames = new Map(projects.map(({ id, name }) => [id, name]));

	const openRun = (runId: string) =>
		navigate({ to: "/training/$runId", params: { runId } });
	const askAgent = (prompt: string = TRAINING_AGENT_PROMPT) => {
		setNewRunOpen(false);
		void createSession(prompt, { preferChat: true });
	};

	return (
		<div className="relative flex h-full w-full flex-1 flex-col overflow-hidden">
			<PageHeader />
			<div className="min-h-0 flex-1 overflow-y-auto">
				<TrainingRunsView
					runs={runs}
					projectNames={projectNames}
					now={now.getTime()}
					isLoading={isLoading}
					errorMessage={error ? errorMessage(error) : null}
					isAskingAgent={isAskingAgent}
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
			</div>
			<NewRunDialog
				open={isNewRunOpen}
				onOpenChange={setNewRunOpen}
				projects={projects}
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
			/>
		</div>
	);
}
