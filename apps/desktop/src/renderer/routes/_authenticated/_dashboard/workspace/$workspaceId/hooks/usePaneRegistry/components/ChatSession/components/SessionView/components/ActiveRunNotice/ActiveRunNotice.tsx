import { Trans } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { useNavigate } from "@tanstack/react-router";
import { useNow } from "renderer/hooks/useNow";
import { AnvilRunStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunStatusBadge";
import { useAnvilRun } from "renderer/routes/_authenticated/_dashboard/hooks/useAnvilRun";
import { RunStatusGlyph } from "renderer/routes/_authenticated/_dashboard/training/components/RunStatusGlyph";
import {
	latestSample,
	metricLabel,
} from "renderer/routes/_authenticated/_dashboard/training/utils/runMetrics";

const CLOCK_TICK_MS = 1000;

/** Keeps the chat's active training run in view above the composer. */
export function ActiveRunNotice({ runId }: { runId: string }) {
	const navigate = useNavigate();
	const { formatNumber } = useFormat();
	const { run, cancel } = useAnvilRun(runId);
	const now = useNow(CLOCK_TICK_MS, run?.status !== "queued");
	if (!run) return null;
	const live = latestSample(run.progress?.samples);
	const openRun = () =>
		void navigate({ to: "/training/$runId", params: { runId } });
	return (
		<div className="@container flex min-w-0 items-center gap-3 py-1.5 pr-2 pl-3 font-sans text-[13px] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:duration-200">
			<RunStatusGlyph
				status={run.status}
				className="shrink-0 @min-[420px]:hidden"
			/>
			<AnvilRunStatusBadge
				status={run.status}
				className="hidden shrink-0 @min-[420px]:inline-flex"
			/>
			<button
				type="button"
				title={run.spec.name}
				onClick={openRun}
				className="min-w-0 flex-1 truncate rounded-sm text-left font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
			>
				{run.spec.name}
			</button>
			{live && (
				<span className="hidden shrink-0 text-muted-foreground tabular-nums @min-[520px]:inline">
					<Trans>
						{metricLabel(live.key)}{" "}
						{formatNumber(live.value, { maximumSignificantDigits: 4 })} at step{" "}
						{formatNumber(live.step)}
					</Trans>
				</span>
			)}
			{run.startedAt && (
				<span className="hidden shrink-0 text-muted-foreground tabular-nums @min-[380px]:inline">
					{formatElapsed(run.startedAt, now.getTime())}
				</span>
			)}
			<div className="flex shrink-0 items-center">
				{run.status !== "canceling" && (
					<Button
						size="sm"
						variant="ghost"
						disabled={cancel.isPending}
						onClick={() => cancel.mutate()}
					>
						<Trans>Cancel run</Trans>
					</Button>
				)}
				<Button
					size="sm"
					variant="ghost"
					className="hidden @min-[420px]:inline-flex"
					onClick={openRun}
				>
					<Trans>Open run</Trans>
				</Button>
			</div>
		</div>
	);
}
