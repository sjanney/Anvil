import { Trans } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@superset/ui/empty";
import { createFileRoute } from "@tanstack/react-router";
import { LuRotateCw, LuTriangleAlert } from "react-icons/lu";
import { AnvilRunProposalCard } from "../components/AnvilRunProposalCard";
import { PageHeader } from "../components/PageHeader";
import { TrainingEmptyState } from "./components/TrainingEmptyState";
import { useStartTrainingChat } from "./hooks/useStartTrainingChat";
import { useTrainingRuns } from "./hooks/useTrainingRuns";

export const Route = createFileRoute("/_authenticated/_dashboard/training/")({
	validateSearch: (
		search: Record<string, unknown>,
	): {
		newRun?: true;
		dataset?: string;
		status?: "active";
		projectId?: string;
	} => ({
		dataset: typeof search.dataset === "string" ? search.dataset : undefined,
		newRun: search.newRun === true ? true : undefined,
		status: search.status === "active" ? "active" : undefined,
		projectId:
			typeof search.projectId === "string" ? search.projectId : undefined,
	}),
	component: TrainingPage,
});

/** What fills the workbench before a run is open: proposals to approve, a first run to start, or an error. */
function TrainingPage() {
	const { runs, proposals, projects, isLoading, error, refetch } =
		useTrainingRuns(false, true);
	const startChat = useStartTrainingChat();
	const projectNames = new Map(projects.map(({ id, name }) => [id, name]));
	return (
		<div className="@container flex min-h-0 flex-1 flex-col">
			<PageHeader />
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="anvil-page max-w-5xl pb-8">
					{error ? (
						<Empty className="py-16">
							<EmptyHeader>
								<EmptyMedia variant="icon">
									<LuTriangleAlert />
								</EmptyMedia>
								<EmptyTitle>
									<Trans>Couldn't load runs</Trans>
								</EmptyTitle>
								<EmptyDescription className="cursor-text select-text">
									{errorMessage(error)}
								</EmptyDescription>
							</EmptyHeader>
							<Button variant="outline" size="sm" onClick={refetch}>
								<LuRotateCw aria-hidden className="size-4" />
								<Trans>Try again</Trans>
							</Button>
						</Empty>
					) : proposals.length > 0 ? (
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
					) : (
						!isLoading &&
						runs.length === 0 && (
							<TrainingEmptyState onAskAgent={(prompt) => startChat(prompt)} />
						)
					)}
				</div>
			</main>
		</div>
	);
}
