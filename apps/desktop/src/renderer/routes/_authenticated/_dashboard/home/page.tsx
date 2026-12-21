import { Trans } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
	LuArrowRight,
	LuFlaskConical,
	LuMessageSquarePlus,
} from "react-icons/lu";
import { useCreateAgentSession } from "renderer/hooks/useCreateAgentSession";
import { useNow } from "renderer/hooks/useNow";
import { AnvilRunCard } from "../components/AnvilRunCard";
import { AnvilRunProposalCard } from "../components/AnvilRunProposalCard";
import { AnvilSectionIntro } from "../components/AnvilSectionIntro";
import { PageHeader } from "../components/PageHeader";
import { TrainingTemplates } from "../components/TrainingTemplates";
import { ModelProviders } from "../training/components/ModelProviders";
import { useStartTrainingChat } from "../training/hooks/useStartTrainingChat";
import { useTrainingRuns } from "../training/hooks/useTrainingRuns";
import { fixRunPrompt } from "../training/utils/runPrompts";
import { HomeNeedsYou } from "./components/HomeNeedsYou";
import { HomeResults } from "./components/HomeResults";
import { unresolvedFailures } from "./utils/unresolvedFailures";

export const Route = createFileRoute("/_authenticated/_dashboard/home/")({
	component: AnvilHome,
});

function AnvilHome() {
	const navigate = useNavigate();
	const minute = useNow(60_000).getTime();
	const startChat = useStartTrainingChat();
	const { createSession, isPending: isAskingAgent } = useCreateAgentSession();
	const { runs, proposals, projects, isLoading, error, refetch } =
		useTrainingRuns(false, true);
	const now = Math.max(minute, ...runs.map((run) => run.finishedAt ?? 0));
	const projectNames = new Map(projects.map(({ id, name }) => [id, name]));
	const active = runs
		.filter(
			({ status }) =>
				status === "running" || status === "canceling" || status === "queued",
		)
		.toSorted((a, b) => a.createdAt - b.createdAt);
	const openRun = (runId: string) =>
		void navigate({ to: "/training/$runId", params: { runId } });

	return (
		<div className="flex min-h-0 w-full flex-1 flex-col">
			<PageHeader className="h-8" />
			<main className="@container min-h-0 flex-1 overflow-y-auto">
				<div className="anvil-page grid max-w-5xl gap-8 pt-1 pb-10">
					<AnvilSectionIntro
						title={<Trans>Home</Trans>}
						actions={
							<>
								<Button size="sm" asChild variant="outline">
									<Link to="/training" search={{ newRun: true }}>
										<LuFlaskConical aria-hidden />
										<Trans>New run</Trans>
									</Link>
								</Button>
								<Button size="sm" onClick={() => startChat()}>
									<LuMessageSquarePlus aria-hidden />
									<Trans>New chat</Trans>
								</Button>
							</>
						}
					/>
					{isLoading ? (
						<Skeleton className="h-40 rounded-xl" />
					) : error ? (
						<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4 text-sm">
							<div className="min-w-0">
								<p className="font-medium">
									<Trans>Couldn't load training runs</Trans>
								</p>
								<p className="text-muted-foreground">{errorMessage(error)}</p>
							</div>
							<Button size="sm" variant="outline" onClick={refetch}>
								<Trans>Try again</Trans>
							</Button>
						</div>
					) : (
						<>
							<HomeNeedsYou
								proposals={
									proposals.length > 0 ? (
										<div className="grid min-w-0 gap-3 @min-[860px]:grid-cols-2">
											{proposals.map((proposal) => (
												<AnvilRunProposalCard
													key={proposal.id}
													proposalId={proposal.id}
													projectName={projectNames.get(proposal.projectId)}
													showRun={false}
												/>
											))}
										</div>
									) : undefined
								}
								failures={unresolvedFailures(runs, now)}
								projectNames={projectNames}
								now={now}
								isAskingAgent={isAskingAgent}
								onFix={(run) =>
									void createSession(fixRunPrompt(run), { preferChat: true })
								}
								onOpenRun={openRun}
							/>
							{active.length > 0 && (
								<section className="min-w-0 space-y-2.5">
									<h2 className="font-medium text-base">
										<Trans>Training now</Trans>
									</h2>
									<div className="grid min-w-0 items-start gap-3 @min-[860px]:grid-cols-2">
										{active.map(({ id }) => (
											<AnvilRunCard key={id} runId={id} />
										))}
									</div>
								</section>
							)}
							<HomeResults
								runs={runs}
								projectNames={projectNames}
								now={now}
								onOpenRun={openRun}
								onOpenAll={() => void navigate({ to: "/training" })}
							/>
						</>
					)}
					<section className="@container min-w-0 space-y-2.5">
						<div className="flex items-center justify-between gap-2">
							<h2 className="font-medium text-base">
								<Trans>Start from an open model</Trans>
							</h2>
							<Button asChild variant="ghost" size="sm">
								<Link to="/training/models">
									<Trans>All models</Trans>
									<LuArrowRight aria-hidden className="size-3.5" />
								</Link>
							</Button>
						</div>
						<ModelProviders
							onSelect={(provider) =>
								void navigate({
									to: "/training/models",
									search: { provider },
								})
							}
						/>
					</section>
					<TrainingTemplates onSelect={(prompt) => startChat(prompt)} />
				</div>
			</main>
		</div>
	);
}
