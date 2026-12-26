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
import { createFileRoute, Link } from "@tanstack/react-router";
import { LuRotateCw, LuTriangleAlert } from "react-icons/lu";
import { AnvilRunProposalCard } from "../components/AnvilRunProposalCard";
import { PageHeader } from "../components/PageHeader";
import { useWindowChromeEnabled } from "../components/WindowChromeScope";
import { TrainingEmptyState } from "./components/TrainingEmptyState";
import { useOpenResult } from "./hooks/useOpenResult";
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
		proposal?: string;
		model?: string;
		result?: string;
	} => ({
		result: typeof search.result === "string" ? search.result : undefined,
		dataset: typeof search.dataset === "string" ? search.dataset : undefined,
		model: typeof search.model === "string" ? search.model : undefined,
		proposal: typeof search.proposal === "string" ? search.proposal : undefined,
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
	const { proposal: openedId } = Route.useSearch();
	const isAlone = useWindowChromeEnabled();
	// The card loads the open plan itself, so it stays through approve and decline.
	const shown = openedId
		? [
				{
					id: openedId,
					projectId:
						proposals.find(({ id }) => id === openedId)?.projectId ?? "",
				},
			]
		: proposals;
	const startChat = useStartTrainingChat();
	const openResult = useOpenResult();
	const projectNames = new Map(projects.map(({ id, name }) => [id, name]));
	return (
		<div className="@container flex min-h-0 flex-1 flex-col">
			<PageHeader
				start={
					openedId && isAlone ? (
						<Link
							to="/training"
							className="no-drag text-muted-foreground text-[13px] hover:text-foreground"
						>
							<Trans context="training section">Runs</Trans>
						</Link>
					) : undefined
				}
			/>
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
					) : shown.length > 0 ? (
						<section className="grid min-w-0 gap-3 @min-[860px]:grid-cols-2">
							{shown.map((proposal) => (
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
							<TrainingEmptyState
								onAskAgent={(prompt) => startChat(prompt)}
								onOpenResult={openResult}
							/>
						)
					)}
				</div>
			</main>
		</div>
	);
}
