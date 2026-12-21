import type { RunMetricSample, RunSpec, RunStatus } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import { ArrowRight } from "lucide-react";
import { LuActivity } from "react-icons/lu";
import { AnvilRunStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunStatusBadge";
import { RunProgressChart } from "renderer/routes/_authenticated/_dashboard/training/components/RunProgressChart";

const LOG_LINES = 4;
const MAX_METRICS = 4;

export interface AnvilRunCardViewProps {
	run: {
		spec: RunSpec;
		status: RunStatus;
		createdAt: number;
		startedAt: number | null;
		finishedAt: number | null;
		exitCode: number | null;
		logTail: string;
	};
	metrics: Record<string, number> | null;
	checkpointCount: number;
	samples?: RunMetricSample[];
	now: number;
	onCancel?: () => void;
	onOpen?: () => void;
	onTry?: () => void;
}

type Tone = "active" | "done" | "failed" | "quiet";

const TONES: Record<RunStatus, Tone> = {
	queued: "active",
	running: "active",
	canceling: "active",
	succeeded: "done",
	failed: "failed",
	canceled: "quiet",
	interrupted: "quiet",
};

function lastLines(text: string): string[] {
	return text
		.split("\n")
		.map((line) => line.trimEnd())
		.filter(Boolean)
		.slice(-LOG_LINES);
}

export function AnvilRunCardView({
	run,
	metrics,
	checkpointCount,
	samples,
	now,
	onCancel,
	onOpen,
	onTry,
}: AnvilRunCardViewProps) {
	const { t } = useLingui();
	const { formatNumber, formatList } = useFormat();
	const tone = TONES[run.status];
	const lines = lastLines(run.logTail);
	const metricEntries = Object.entries(metrics ?? {});
	const shownMetrics = metricEntries.slice(0, MAX_METRICS);
	const hiddenMetrics = metricEntries.length - shownMetrics.length;
	const elapsed = run.startedAt
		? formatElapsed(run.startedAt, run.finishedAt ?? now)
		: null;
	const gpus =
		run.spec.gpuIds.length > 0
			? t({
					message: `GPU ${formatList(run.spec.gpuIds.map(String))}`,
					context: "which GPUs a training run uses",
				})
			: null;
	const canCancel = run.status === "queued" || run.status === "running";

	return (
		<section
			aria-label={run.spec.name}
			className={cn(
				"flex flex-col gap-3 rounded-xl border p-3.5 transition-colors",
				tone === "failed"
					? "border-destructive/30 bg-destructive/[0.04]"
					: "border-border bg-card",
			)}
		>
			<div className="flex min-w-0 items-start gap-3">
				<div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--anvil-air)] text-[var(--anvil-ink-blue)]">
					<LuActivity className="size-4" />
				</div>
				<div className="flex min-w-0 flex-1 flex-col gap-0.5">
					<div className="flex min-w-0 items-center gap-2">
						<h3 className="min-w-0 truncate font-medium text-sm">
							{run.spec.name}
						</h3>
						<AnvilRunStatusBadge
							className="ml-auto shrink-0"
							status={run.status}
						/>
					</div>
					{(gpus || elapsed || run.status === "queued") && (
						<p className="flex flex-wrap items-center gap-1.5 text-muted-foreground text-xs">
							{gpus && <span>{gpus}</span>}
							{gpus && (elapsed || run.status === "queued") && (
								<span aria-hidden>·</span>
							)}
							{run.status === "queued" ? (
								<Trans>Waiting for the GPU queue</Trans>
							) : (
								elapsed
							)}
						</p>
					)}
				</div>
			</div>

			{lines.length > 0 && tone !== "done" && (
				<details className="text-muted-foreground text-xs">
					<summary className="w-fit cursor-pointer rounded-sm py-1 hover:text-foreground">
						<Trans>Logs</Trans>
					</summary>
					<pre className="overflow-hidden rounded-lg bg-[var(--anvil-air)] px-3 py-2 font-mono text-muted-foreground text-xs leading-5">
						{lines.map((line, index) => (
							<span
								// biome-ignore lint/suspicious/noArrayIndexKey: log lines repeat, and their order is their identity
								key={index}
								className={cn(
									"block",
									index === lines.length - 1 && "text-foreground",
									index === lines.length - 1 && tone === "failed"
										? "whitespace-pre-wrap break-words"
										: "truncate",
								)}
							>
								{line}
							</span>
						))}
					</pre>
				</details>
			)}

			{samples?.length ? (
				<RunProgressChart compact series={[{ name: run.spec.name, samples }]} />
			) : null}
			{shownMetrics.length > 0 && (
				<dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
					{shownMetrics.map(([key, value]) => (
						<div
							key={key}
							className="flex min-w-0 flex-col rounded-lg bg-[var(--anvil-air)] px-3 py-2"
						>
							<dt
								className="truncate text-muted-foreground text-xs"
								title={key}
							>
								{key}
							</dt>
							<dd className="font-medium text-lg tabular-nums">
								{formatNumber(value, { maximumSignificantDigits: 4 })}
							</dd>
						</div>
					))}
				</dl>
			)}

			<div className="flex flex-wrap items-center justify-between gap-2">
				<span className="min-w-0 text-muted-foreground text-xs">
					{run.status === "failed" && run.exitCode !== null && (
						<Trans>Exited with code {run.exitCode}</Trans>
					)}
					{run.status !== "failed" &&
						checkpointCount > 0 &&
						(checkpointCount === 1 ? (
							<Trans>1 checkpoint saved</Trans>
						) : (
							<Trans>{checkpointCount} checkpoints saved</Trans>
						))}
					{hiddenMetrics > 0 && (
						<span className="ml-2">
							<Trans>{hiddenMetrics} more metrics</Trans>
						</span>
					)}
				</span>
				<div className="ml-auto flex flex-wrap items-center gap-2">
					{canCancel && onCancel && (
						<Button onClick={onCancel} size="sm" variant="ghost">
							<Trans>Cancel run</Trans>
						</Button>
					)}
					{onTry && (
						<Button onClick={onTry} size="sm" className="rounded-full">
							<Trans>Playground</Trans>
						</Button>
					)}
					{onOpen && (
						<Button
							onClick={onOpen}
							size="sm"
							variant="outline"
							className="rounded-full"
						>
							<Trans>Open run</Trans>
							<ArrowRight className="ml-1.5 size-3.5" />
						</Button>
					)}
				</div>
			</div>
		</section>
	);
}
