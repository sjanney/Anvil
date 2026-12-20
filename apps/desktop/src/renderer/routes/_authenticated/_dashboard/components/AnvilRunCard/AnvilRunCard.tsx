import { useNavigate } from "@tanstack/react-router";
import { useNow } from "renderer/hooks/useNow";
import { AnvilRunCardView } from "./components/AnvilRunCardView";
import { useAnvilRun } from "./hooks/useAnvilRun";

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
	return (
		<AnvilRunCardView
			run={run}
			metrics={run.artifacts.metrics}
			checkpointCount={run.artifacts.checkpoints.length}
			now={now.getTime()}
			onCancel={() => {
				if (!cancel.isPending) cancel.mutate();
			}}
			onOpen={() => navigate({ to: "/training", search: { run: runId } })}
		/>
	);
}
