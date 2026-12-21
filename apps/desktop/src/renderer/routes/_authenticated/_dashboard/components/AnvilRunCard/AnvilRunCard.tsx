import { useNavigate } from "@tanstack/react-router";
import { useNow } from "renderer/hooks/useNow";
import { useAnvilRun } from "renderer/routes/_authenticated/_dashboard/hooks/useAnvilRun";
import { AnvilRunCardView } from "./components/AnvilRunCardView";

const CLOCK_TICK_MS = 1000;

/** A training run on this machine, kept current while it is active. Renders nothing for a run this host does not have. */
export function AnvilRunCard({ runId }: { runId: string }) {
	const navigate = useNavigate();
	const { run, cancel } = useAnvilRun(runId);
	const active =
		run?.status === "queued" ||
		run?.status === "running" ||
		run?.status === "canceling";
	const now = useNow(CLOCK_TICK_MS, active);
	if (!run) return null;
	const canTry =
		run.status === "succeeded" &&
		run.artifacts.checkpoints.includes("bigram.json");
	return (
		<AnvilRunCardView
			run={run}
			metrics={run.artifacts.metrics}
			samples={run.progress?.samples}
			checkpointCount={run.artifacts.checkpoints.length}
			now={now.getTime()}
			onCancel={() => {
				if (!cancel.isPending) cancel.mutate();
			}}
			onOpen={() => navigate({ to: "/training/$runId", params: { runId } })}
			onTry={
				canTry
					? () =>
							navigate({
								to: "/training/playground",
								search: { model: "anvil/tiny-text", checkpointRunId: runId },
							})
					: undefined
			}
		/>
	);
}
