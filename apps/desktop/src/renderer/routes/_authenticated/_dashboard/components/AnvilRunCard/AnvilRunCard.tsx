import { wantsGpu } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { useNow } from "renderer/hooks/useNow";
import { AnvilDisclosure } from "renderer/routes/_authenticated/_dashboard/components/AnvilDisclosure";
import { DiskLimitButton } from "renderer/routes/_authenticated/_dashboard/components/DiskLimitButton";
import { useAnvilRun } from "renderer/routes/_authenticated/_dashboard/hooks/useAnvilRun";
import { useRunPlace } from "renderer/routes/_authenticated/_dashboard/hooks/useRunPlace";
import { useRunWaits } from "renderer/routes/_authenticated/_dashboard/hooks/useRunWaits";
import { useRunHistory } from "renderer/routes/_authenticated/_dashboard/training/hooks/useRunHistory";
import { newestOpenCheckpoint } from "renderer/routes/_authenticated/_dashboard/training/utils/newestOpenCheckpoint";
import { previousBest } from "renderer/routes/_authenticated/_dashboard/training/utils/runMetrics";
import {
	fixRunPrompt,
	nextRunPrompt,
} from "renderer/routes/_authenticated/_dashboard/training/utils/runPrompts";
import { placeKey } from "renderer/routes/_authenticated/_dashboard/utils/runPlace";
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
	const { placeNameOf } = useRunPlace(run ? [run] : []);
	const [expanded, setExpanded] = useState(!compact);
	const active =
		run?.status === "queued" ||
		run?.status === "running" ||
		run?.status === "canceling";
	const waits = useRunWaits(run?.status === "queued");
	const now = useNow(CLOCK_TICK_MS, active);
	if (active && !expanded) setExpanded(true);
	const commandDetails = command ? (
		<AnvilDisclosure
			label={<Trans>Command</Trans>}
			className="text-muted-foreground text-xs"
		>
			<div className="mt-1">{command}</div>
		</AnvilDisclosure>
	) : null;
	if (!run) return commandDetails;
	const { metrics, checkpoints } = run.artifacts;
	const newest = newestOpenCheckpoint(run.progress?.checkpoints);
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
		<div
			className={cn(
				"flex min-w-0 flex-col gap-1.5",
				compact &&
					"motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 motion-safe:duration-200",
			)}
		>
			{commandDetails}
			<AnvilRunCardView
				run={run}
				placeName={placeNameOf(run)}
				metrics={metrics}
				samples={run.progress?.samples}
				checkpointCount={checkpoints.length}
				bestCheckpoint={run.progress?.checkpoints.find(({ best }) => best)}
				previousBest={best}
				waitingFor={
					history.find(
						({ status, spec, place }) =>
							(status === "running" || status === "canceling") &&
							placeKey(place) === "local" &&
							placeKey(run.place) === "local" &&
							wantsGpu(spec) === wantsGpu(run.spec),
					)?.spec.name
				}
				wait={waits.get(runId)}
				waitAction={<DiskLimitButton />}
				now={now.getTime()}
				onCancel={() => {
					if (!cancel.isPending) cancel.mutate();
				}}
				onOpen={() => navigate({ to: "/training/$runId", params: { runId } })}
				onTry={
					newest && !active
						? () =>
								navigate({
									to: "/training/playground",
									search: { run: runId, checkpoint: newest.name },
								})
						: undefined
				}
				onFix={onAskAgent && (() => onAskAgent(fixRunPrompt(run)))}
				onSuggestNext={onAskAgent && (() => onAskAgent(nextRunPrompt(run)))}
			/>
		</div>
	);
}
