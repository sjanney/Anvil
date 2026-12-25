import type { ExperimentStart } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@superset/ui/empty";
import { Skeleton } from "@superset/ui/skeleton";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { LuFlaskConical, LuPlus } from "react-icons/lu";
import { useCreateAgentSession } from "renderer/hooks/useCreateAgentSession";
import { useNow } from "renderer/hooks/useNow";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { AnvilSectionIntro } from "../../components/AnvilSectionIntro";
import { RetryNote } from "../components/RetryNote";
import { TrainingWorkspace } from "../components/TrainingWorkspace";
import { useExperiments } from "../hooks/useExperiments";
import { useTestSets } from "../hooks/useTestSets";
import { useTrainingRuns } from "../hooks/useTrainingRuns";
import { runExperimentPrompt } from "../utils/runPrompts";
import { ExperimentList } from "./components/ExperimentList";
import { NewExperimentDialog } from "./components/NewExperimentDialog";

const CLOCK_TICK_MS = 30_000;

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/experiments/",
)({
	validateSearch: (search: Record<string, unknown>): { new?: true } => ({
		new: search.new === true ? true : undefined,
	}),
	component: ExperimentsPage,
});

function ExperimentsPage() {
	const { t } = useLingui();
	const cache = useQueryClient();
	const now = useNow(CLOCK_TICK_MS);
	const { activeHostUrl, client } = useAnvilHost();
	const { new: isOpen = false } = Route.useSearch();
	const navigate = Route.useNavigate();
	// The address holds it, so the same link opens it a second time.
	const setIsOpen = (next: boolean) =>
		void navigate({ search: next ? { new: true } : {}, replace: true });
	const experiments = useExperiments();
	const { sets } = useTestSets();
	const { projects, runs } = useTrainingRuns();
	const { createSession } = useCreateAgentSession();
	const start = useMutation({
		mutationFn: async ({
			projectId,
			input,
		}: {
			projectId: string;
			input: ExperimentStart;
		}) => {
			if (!client) throw new Error(t`The host service is not running`);
			return client.anvilRuns.experiments.start.mutate({ projectId, ...input });
		},
		onSuccess: (experiment) => {
			setIsOpen(false);
			void cache.invalidateQueries({
				queryKey: ["anvil-training", activeHostUrl],
			});
			void createSession(runExperimentPrompt(experiment), {
				preferChat: true,
				projectId: experiment.projectId,
			});
		},
	});
	const openDialog = () => {
		start.reset();
		setIsOpen(true);
	};

	return (
		<TrainingWorkspace>
			<AnvilSectionIntro
				title={<Trans>Experiments</Trans>}
				description={
					<Trans>
						A goal, a budget, and the runs that try to reach it. Anvil compares
						seeds before it calls a result better.
					</Trans>
				}
				actions={
					<Button size="sm" onClick={openDialog}>
						<LuPlus aria-hidden />
						<Trans>New experiment</Trans>
					</Button>
				}
			/>
			{experiments.data && experiments.isError && <RetryNote />}
			{experiments.data === undefined && experiments.error ? (
				<p role="alert" className="text-muted-foreground text-sm">
					{errorMessage(experiments.error)}
				</p>
			) : experiments.data === undefined ? (
				<Skeleton className="h-28 rounded-xl" />
			) : experiments.data.length ? (
				<ExperimentList
					experiments={experiments.data}
					projectNames={new Map(projects.map(({ id, name }) => [id, name]))}
					now={now.getTime()}
				/>
			) : (
				<Empty className="rounded-xl border border-border py-16">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<LuFlaskConical />
						</EmptyMedia>
						<EmptyTitle>
							<Trans>No experiments yet</Trans>
						</EmptyTitle>
						<EmptyDescription>
							<Trans>
								Set a goal such as a lower validation loss. An agent runs the
								trials and reports what worked.
							</Trans>
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			)}
			<NewExperimentDialog
				open={isOpen}
				onOpenChange={setIsOpen}
				projects={projects}
				defaultProjectId={runs[0]?.projectId}
				testSets={sets.map(({ name }) => name)}
				isStarting={start.isPending}
				error={start.error ? errorMessage(start.error) : null}
				onStart={(projectId, input) => start.mutate({ projectId, input })}
			/>
		</TrainingWorkspace>
	);
}
