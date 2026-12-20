import type { RunSpec, RunStatus } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { SpinningIcon } from "@superset/ui/atoms/SpinningIcon";
import { Badge } from "@superset/ui/badge";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import { ArrowRight, Loader2 } from "lucide-react";
import { LuActivity } from "react-icons/lu";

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
	now: number;
	onCancel?: () => void;
	onOpen?: () => void;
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
	now,
	onCancel,
	onOpen,
}: AnvilRunCardViewProps) {
	const { t } = useLingui();
	const { formatNumber, formatList } = useFormat();
	const tone = TONES[run.status];
	const lines = lastLines(run.logTail);
	const metricEntries = Object.entries(metrics ?? {});
	const shownMetrics = metricEntries.slice(0, MAX_METRICS);
	const hiddenMetrics = metricEntries.length - shownMetrics.length;
	const statusLabels: Record<RunStatus, string> = {
		queued: t({ message: "Queued", context: "training run status" }),
		running: t({ message: "Running", context: "training run status" }),
		canceling: t({ message: "Canceling", context: "training run status" }),
		succeeded: t({ message: "Completed", context: "training run status" }),
		failed: t({ message: "Failed", context: "training run status" }),
		canceled: t({ message: "Canceled", context: "training run status" }),
		interrupted: t({ message: "Stopped", context: "training run status" }),
	};
	const elapsed = run.startedAt
		? formatElapsed(run.startedAt, run.finishedAt ?? now)
		: null;
	const command = [run.spec.command, ...run.spec.args].join(" ");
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
					: "border-border/60 bg-muted/20",
			)}
		>
			<div className="flex min-w-0 items-start gap-3">
				<div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
					<LuActivity className="size-4" />
				</div>
				<div className="flex min-w-0 flex-1 flex-col gap-0.5">
					<div className="flex min-w-0 items-center gap-2">
						<h3 className="min-w-0 truncate font-medium text-sm">
							{run.spec.name}
						</h3>
						<Badge
							className={cn(
								"ml-auto shrink-0",
								tone === "failed" &&
									"border-destructive/40 bg-destructive/10 text-destructive",
							)}
							variant={
								run.status === "succeeded"
									? "success"
									: tone === "active" || tone === "failed"
										? "outline"
										: "secondary"
							}
						>
							{tone === "active" && run.status !== "queued" && (
								<SpinningIcon className="size-3" icon={Loader2} />
							)}
							{statusLabels[run.status]}
						</Badge>
					</div>
					<p className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
						<span className="min-w-0 truncate font-mono" title={command}>
							{command}
						</span>
						{gpus && (
							<>
								<span aria-hidden>·</span>
								<span className="shrink-0">{gpus}</span>
							</>
						)}
						{run.status === "queued" ? (
							<>
								<span aria-hidden>·</span>
								<span className="shrink-0">
									<Trans>Waiting for the GPU queue</Trans>
								</span>
							</>
						) : (
							elapsed && (
								<>
									<span aria-hidden>·</span>
									<span className="shrink-0 tabular-nums">{elapsed}</span>
								</>
							)
						)}
					</p>
				</div>
			</div>

			{lines.length > 0 && tone !== "done" && (
				<pre className="overflow-hidden rounded-lg bg-background/60 px-3 py-2 font-mono text-muted-foreground text-xs leading-5">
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
			)}

			{shownMetrics.length > 0 && (
				<dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
					{shownMetrics.map(([key, value]) => (
						<div
							key={key}
							className="flex min-w-0 flex-col rounded-lg bg-background/60 px-3 py-2"
						>
							<dt
								className="truncate text-muted-foreground text-xs"
								title={key}
							>
								{key}
							</dt>
							<dd className="font-medium text-sm tabular-nums">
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
				<div className="ml-auto flex items-center gap-2">
					{canCancel && onCancel && (
						<Button onClick={onCancel} size="sm" variant="ghost">
							<Trans>Cancel run</Trans>
						</Button>
					)}
					{onOpen && (
						<Button onClick={onOpen} size="sm" variant="outline">
							<Trans>Open run</Trans>
							<ArrowRight className="ml-1.5 size-3.5" />
						</Button>
					)}
				</div>
			</div>
		</section>
	);
}
