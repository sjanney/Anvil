import { wantsGpu } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { useNow } from "renderer/hooks/useNow";
import { useAnvilRun } from "renderer/routes/_authenticated/_dashboard/hooks/useAnvilRun";
import { useRunHistory } from "renderer/routes/_authenticated/_dashboard/training/hooks/useRunHistory";
import { previousBest } from "renderer/routes/_authenticated/_dashboard/training/utils/runMetrics";
import {
	fixRunPrompt,
	nextRunPrompt,
} from "renderer/routes/_authenticated/_dashboard/training/utils/runPrompts";
import { AnvilRunCardView } from "./components/AnvilRunCardView";
import { AnvilRunRowView } from "./components/AnvilRunRowView";

const CLOCK_TICK_MS = 1000;

/** A training run on this machine, kept current while it is active. Shows only its command for a run this host does not have. */
export function AnvilRunCard({
	runId,
	compact = false,
	command,
	onAskAgent,
}: {
	runId: string;
	/** Start a finished run as one line. */
	compact?: boolean;
	command?: ReactNode;
	onAskAgent?: (prompt: string) => void;
}) {
	const navigate = useNavigate();
	const { run, cancel } = useAnvilRun(runId);
	const history = useRunHistory();
	const [expanded, setExpanded] = useState(!compact);
	const active =
		run?.status === "queued" ||
		run?.status === "running" ||
		run?.status === "canceling";
	const now = useNow(CLOCK_TICK_MS, active);
	if (active && !expanded) setExpanded(true);
	const commandDetails = command ? (
		<details className="text-muted-foreground text-xs">
			<summary className="w-fit cursor-pointer rounded-sm hover:text-foreground">
				<Trans>Command</Trans>
			</summary>
			<div className="mt-1">{command}</div>
		</details>
	) : null;
	if (!run) return commandDetails;
	const { metrics, checkpoints } = run.artifacts;
	const best = previousBest({ ...run, metrics }, history);
	if (!expanded)
		return (
			<AnvilRunRowView
				run={run}
				metrics={metrics}
				previousBest={best}
				onExpand={() => setExpanded(true)}
			/>
		);
	return (
		<div className="flex min-w-0 flex-col gap-1.5">
			{commandDetails}
			<AnvilRunCardView
				run={run}
				metrics={metrics}
				samples={run.progress?.samples}
				checkpointCount={checkpoints.length}
				previousBest={best}
				waitingFor={
					history.find(
						({ status, spec }) =>
							(status === "running" || status === "canceling") &&
							wantsGpu(spec) === wantsGpu(run.spec),
					)?.spec.name
				}
				now={now.getTime()}
				onCancel={() => {
					if (!cancel.isPending) cancel.mutate();
				}}
				onOpen={() => navigate({ to: "/training/$runId", params: { runId } })}
				onTry={
					run.status === "succeeded" && checkpoints.includes("bigram.json")
						? () =>
								navigate({
									to: "/training/playground",
									search: { model: "anvil/tiny-text", checkpointRunId: runId },
								})
						: undefined
				}
				onFix={onAskAgent && (() => onAskAgent(fixRunPrompt(run)))}
				onSuggestNext={onAskAgent && (() => onAskAgent(nextRunPrompt(run)))}
			/>
		</div>
	);
}
