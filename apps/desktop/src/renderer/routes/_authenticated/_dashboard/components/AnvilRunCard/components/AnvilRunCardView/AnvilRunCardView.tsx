import type {
	RunConfiguration,
	RunMetricSample,
	RunSpec,
	RunStatus,
	RunStopReason,
} from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import type { ReactNode } from "react";
import { LuArrowRight, LuSparkles, LuWrench } from "react-icons/lu";
import { AnvilCollapse } from "renderer/routes/_authenticated/_dashboard/components/AnvilCollapse";
import { AnvilDisclosure } from "renderer/routes/_authenticated/_dashboard/components/AnvilDisclosure";
import { AnvilMetricNumber } from "renderer/routes/_authenticated/_dashboard/components/AnvilMetricNumber";
import { AnvilRunDelta } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunDelta";
import { AnvilRunFailure } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunFailure";
import { AnvilRunStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunStatusBadge";
import { AnvilRunWait } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunWait";
import { useGpuLabel } from "renderer/routes/_authenticated/_dashboard/hooks/useGpuLabel";
import type { RunWait } from "renderer/routes/_authenticated/_dashboard/hooks/useRunWaits";
import {
	headlineMetric,
	latestSample,
	metricFormat,
	metricLabel,
} from "renderer/routes/_authenticated/_dashboard/training/utils/runMetrics";
import { isContactLost } from "renderer/routes/_authenticated/_dashboard/utils/runPlace";
import { RunCardChart } from "./components/RunCardChart";

const LOG_LINES = 4;
const MAX_OTHER_METRICS = 4;

export interface AnvilRunCardViewProps {
	/** Set for a run that trains somewhere else. */
	placeName?: string | null;
	run: {
		spec: RunSpec;
		status: RunStatus;
		createdAt: number;
		startedAt: number | null;
		finishedAt: number | null;
		exitCode: number | null;
		stopReason?: RunStopReason | null;
		assignedGpuIds?: number[] | null;
		logTail: string;
		configuration?: RunConfiguration | null;
	};
	metrics: Record<string, number> | null;
	checkpointCount: number;
	/** The checkpoint with the best score. */
	bestCheckpoint?: { step?: number; validationLoss?: number };
	samples?: RunMetricSample[];
	previousBest?: number | null;
	/** The run that holds the machine while this one is queued. */
	waitingFor?: string;
	/** Why the queued run has not started. */
	wait?: RunWait;
	waitAction?: ReactNode;
	now: number;
	onCancel?: () => void;
	onOpen?: () => void;
	onTry?: () => void;
	onFix?: () => void;
	onSuggestNext?: () => void;
}

function lastLines(text: string): string {
	return text
		.split("\n")
		.map((line) => line.trimEnd())
		.filter(Boolean)
		.slice(-LOG_LINES)
		.join("\n");
}

export function AnvilRunCardView({
	run,
	metrics,
	checkpointCount,
	bestCheckpoint,
	samples,
	previousBest = null,
	waitingFor,
	wait,
	waitAction,
	now,
	onCancel,
	onOpen,
	onTry,
	onFix,
	onSuggestNext,
	placeName,
}: AnvilRunCardViewProps) {
	const { formatNumber } = useFormat();
	const gpuLabel = useGpuLabel();
	const { status } = run;
	const isLive = status === "running" || status === "canceling";
	const log = lastLines(run.logTail);
	const headline = headlineMetric(metrics);
	const live = isLive ? latestSample(samples) : null;
	const figure = headline ?? live;
	const others = Object.entries(metrics ?? {}).filter(
		([key]) => key !== headline?.key,
	);
	const shownOthers = others.slice(0, MAX_OTHER_METRICS);
	const hiddenCount = others.length - shownOthers.length;
	const facts: { key: string; text: ReactNode }[] = [
		{ key: "model", text: run.configuration?.model },
		{ key: "dataset", text: run.configuration?.dataset },
		{
			key: "gpus",
			text: placeName ?? gpuLabel(run),
		},
		{
			key: "elapsed",
			text: run.startedAt
				? formatElapsed(run.startedAt, run.finishedAt ?? now)
				: null,
		},
	].filter(({ text }) => text);

	return (
		<section
			aria-label={run.spec.name}
			className="@container flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4"
		>
			<header className="flex min-w-0 items-start justify-between gap-3">
				<div className="min-w-0 space-y-0.5">
					<h3 className="truncate font-medium text-sm" title={run.spec.name}>
						{run.spec.name}
					</h3>
					<p className="flex min-w-0 flex-wrap gap-x-1.5 text-muted-foreground text-xs">
						{facts.map(({ key, text }, index) => (
							<span key={key} className="min-w-0 break-words">
								{index > 0 && (
									<span aria-hidden className="mr-1.5">
										·
									</span>
								)}
								<span className="tabular-nums">{text}</span>
							</span>
						))}
					</p>
				</div>
				<AnvilRunStatusBadge status={status} className="shrink-0" />
			</header>

			{isContactLost(run) && (
				<output className="-mt-1 text-amber-700 text-sm dark:text-amber-400">
					<Trans>Lost contact, it may still be training.</Trans>
				</output>
			)}

			<AnvilCollapse open={status === "queued"} className="-mt-3">
				<div className="pt-3 text-muted-foreground text-sm">
					<AnvilRunWait
						placeName={placeName ?? undefined}
						wait={wait}
						waitingFor={waitingFor}
						action={waitAction}
					/>
				</div>
			</AnvilCollapse>
			<AnvilCollapse open={status === "canceling"} className="-mt-3">
				<p className="pt-3 text-muted-foreground text-sm">
					<Trans>
						Saving a checkpoint, then stopping. This can take 30 seconds.
					</Trans>
				</p>
			</AnvilCollapse>
			<AnvilCollapse open={status === "failed"} className="-mt-3">
				<div className="pt-3">
					<AnvilRunFailure
						logTail={run.logTail}
						exitCode={run.exitCode}
						stopReason={run.stopReason}
					/>
				</div>
			</AnvilCollapse>

			{(figure || !!samples?.length) && (
				<div className="flex min-w-0 flex-col gap-x-6 gap-y-2 @min-[420px]:flex-row @min-[420px]:items-end">
					{figure && (
						<div className="shrink-0">
							<p className="text-muted-foreground text-xs" title={figure.key}>
								{live && figure === live ? (
									<Trans>
										{metricLabel(live.key)} at step {formatNumber(live.step)}
									</Trans>
								) : (
									metricLabel(figure.key)
								)}
							</p>
							<p className="font-medium text-2xl tabular-nums leading-tight">
								<AnvilMetricNumber
									key={`${figure === live}:${figure.key}`}
									metric={figure.key}
									value={figure.value}
								/>
							</p>
							{headline && (
								<AnvilRunDelta metric={headline} previousBest={previousBest} />
							)}
						</div>
					)}
					{samples?.length ? (
						<div className="min-w-0 flex-1">
							<RunCardChart
								live={isLive}
								name={run.spec.name}
								samples={samples}
							/>
						</div>
					) : null}
				</div>
			)}

			{shownOthers.length > 0 && (
				<dl className="flex min-w-0 flex-wrap gap-x-5 gap-y-1 text-xs">
					{shownOthers.map(([key, value]) => (
						<div key={key} className="flex min-w-0 gap-1.5">
							<dt className="truncate text-muted-foreground" title={key}>
								{metricLabel(key)}
							</dt>
							<dd className="tabular-nums">
								{formatNumber(value, metricFormat(key, value))}
							</dd>
						</div>
					))}
					{hiddenCount > 0 && (
						<div className="text-muted-foreground">
							<Trans>+{hiddenCount} more</Trans>
						</div>
					)}
				</dl>
			)}

			{log && status !== "succeeded" && (
				<AnvilDisclosure
					label={<Trans>Logs</Trans>}
					className="text-muted-foreground text-xs"
				>
					<pre className="mt-1.5 cursor-text select-text whitespace-pre-wrap break-words font-mono text-xs leading-5">
						{log}
					</pre>
				</AnvilDisclosure>
			)}

			<footer className="flex flex-wrap items-center justify-between gap-2">
				<span className="min-w-0 text-muted-foreground text-xs">
					{checkpointCount > 0 &&
						(checkpointCount === 1 ? (
							<Trans>1 checkpoint saved</Trans>
						) : (
							<Trans>{checkpointCount} checkpoints saved</Trans>
						))}
					{checkpointCount > 1 && bestCheckpoint?.step !== undefined && (
						<>
							{" · "}
							{bestCheckpoint.validationLoss === undefined ? (
								<Trans>best at step {formatNumber(bestCheckpoint.step)}</Trans>
							) : (
								<Trans>
									best at step {formatNumber(bestCheckpoint.step)}, validation
									loss{" "}
									{formatNumber(
										bestCheckpoint.validationLoss,
										metricFormat("loss", bestCheckpoint.validationLoss),
									)}
								</Trans>
							)}
						</>
					)}
				</span>
				<div className="-mr-1 ml-auto flex flex-wrap items-center justify-end gap-1">
					{(status === "queued" || status === "running") && onCancel && (
						<Button onClick={onCancel} size="sm" variant="ghost">
							<Trans>Cancel run</Trans>
						</Button>
					)}
					{onOpen && (
						<Button onClick={onOpen} size="sm" variant="ghost">
							<Trans>Open run</Trans>
							<LuArrowRight aria-hidden className="size-3.5" />
						</Button>
					)}
					{onTry && (
						<Button onClick={onTry} size="sm" variant="outline">
							<Trans>Playground</Trans>
						</Button>
					)}
					{status === "succeeded" && onSuggestNext && (
						<Button onClick={onSuggestNext} size="sm" variant="outline">
							<LuSparkles aria-hidden className="size-3.5" />
							<Trans>Suggest next run</Trans>
						</Button>
					)}
					{status === "failed" && onFix && (
						<Button onClick={onFix} size="sm" className="ml-1">
							<LuWrench aria-hidden className="size-3.5" />
							<Trans>Fix and rerun</Trans>
						</Button>
					)}
				</div>
			</footer>
		</section>
	);
}
