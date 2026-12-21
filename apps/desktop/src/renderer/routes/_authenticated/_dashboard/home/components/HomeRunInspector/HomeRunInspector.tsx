import { Trans } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import { LuArrowUpRight, LuChevronDown, LuPackage } from "react-icons/lu";
import { useNow } from "renderer/hooks/useNow";
import { AnvilRunStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunStatusBadge";
import { RunOutput } from "renderer/routes/_authenticated/_dashboard/training/$runId/components/RunRecordView/components/RunOutput";
import type { TrainingRunRow } from "renderer/routes/_authenticated/_dashboard/training/components/TrainingRunsView/types";
import type { RunRecord } from "renderer/routes/_authenticated/_dashboard/training/types";

import { RecentRunDurations } from "./components/RecentRunDurations";

interface HomeRunInspectorProps {
	run: RunRecord | null;
	isLoading: boolean;
	now?: number;
	onOpen: () => void;
	runs: TrainingRunRow[];
	onSelectRun: (runId: string) => void;
	onCompare: (ids: string[]) => void;
}

export function HomeRunInspector({
	run,
	isLoading,
	now,
	onOpen,
	runs,
	onSelectRun,
	onCompare,
}: HomeRunInspectorProps) {
	const { formatNumber, formatDateTime } = useFormat();
	const clock = useNow(
		1000,
		now === undefined &&
			(run?.status === "running" || run?.status === "canceling"),
	);

	if (isLoading) return <Skeleton className="h-52 rounded-2xl" />;
	if (!run) {
		return (
			<div className="rounded-2xl border border-border p-5 text-muted-foreground text-sm">
				<Trans>This training run is not on this machine.</Trans>
			</div>
		);
	}

	const metrics = Object.entries(run.artifacts.metrics ?? {});
	const times = [
		{ key: "queued", label: <Trans>Queued</Trans>, time: run.createdAt },
		{ key: "started", label: <Trans>Started</Trans>, time: run.startedAt },
		{ key: "finished", label: <Trans>Finished</Trans>, time: run.finishedAt },
	];

	return (
		<section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card">
			<header className="flex flex-wrap items-center justify-between gap-3 border-border border-b px-5 py-4 sm:px-6">
				<div className="flex min-w-0 flex-wrap items-center gap-2.5">
					<h2 className="min-w-0 break-words font-medium text-[1.375rem] tracking-tight">
						{run.spec.name}
					</h2>
					<AnvilRunStatusBadge status={run.status} />
				</div>
				<Button
					variant="outline"
					size="sm"
					className="rounded-full"
					onClick={onOpen}
				>
					<Trans>Open run</Trans>
					<LuArrowUpRight aria-hidden className="size-3.5" />
				</Button>
			</header>

			<div className="grid flex-1 @min-[730px]:grid-cols-[minmax(0,2fr)_minmax(15rem,1fr)]">
				<div className="min-w-0 space-y-4 p-5 sm:px-6">
					<section className="space-y-3">
						<h3 className="font-medium">
							<Trans>Results</Trans>
						</h3>
						{metrics.length ? (
							<dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-3">
								{metrics.slice(0, 8).map(([name, value]) => (
									<div
										key={name}
										className="min-w-0 rounded-xl bg-[var(--anvil-air)] p-4"
									>
										<dt
											className="truncate text-muted-foreground text-sm"
											title={name}
										>
											{name}
										</dt>
										<dd className="mt-1 font-medium text-2xl tabular-nums">
											{formatNumber(value, { maximumSignificantDigits: 4 })}
										</dd>
									</div>
								))}
							</dl>
						) : (
							<p className="text-muted-foreground text-sm">
								<Trans>No results</Trans>
							</p>
						)}
					</section>
					<RecentRunDurations
						runs={runs.filter((entry) => entry.projectId === run.projectId)}
						selectedRunId={run.id}
						onSelectRun={onSelectRun}
						onCompare={onCompare}
					/>
					<details className="group rounded-xl border border-border p-3">
						<summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-md px-1 font-medium text-sm focus-visible:outline">
							<Trans>Logs</Trans>
							<LuChevronDown
								aria-hidden
								className="size-4 group-open:rotate-180"
							/>
						</summary>
						<div className="mt-3">
							<RunOutput
								logTail={run.logTail}
								logTruncated={run.logTruncated}
							/>
						</div>
					</details>
				</div>

				<div className="min-w-0 space-y-5 border-border border-t p-5 sm:px-6 @min-[730px]:border-t-0 @min-[730px]:border-l">
					<section>
						<h3 className="font-medium">
							<Trans>Activity</Trans>
						</h3>
						<ol className="mt-4 ml-1 space-y-4 border-border border-l pl-4">
							{times.map(({ key, label, time }) => (
								<li
									key={key}
									className="relative flex flex-wrap items-baseline justify-between gap-x-2 text-sm"
								>
									<span
										aria-hidden
										className={`absolute top-1.5 -left-[21px] size-2 rounded-full ${time === null ? "border border-border bg-card" : "bg-[var(--anvil-ink-blue)]"}`}
									/>
									<span>{label}</span>
									<span className="text-muted-foreground tabular-nums">
										{time === null
											? "—"
											: formatDateTime(time, {
													dateStyle: "medium",
													timeStyle: "short",
												})}
									</span>
								</li>
							))}
						</ol>
						{run.startedAt !== null && (
							<dl className="mt-4 flex flex-wrap justify-between gap-2 border-border border-t pt-3 text-sm">
								<dt>
									<Trans>Duration</Trans>
								</dt>
								<dd className="text-muted-foreground tabular-nums">
									{formatElapsed(
										run.startedAt,
										run.finishedAt ?? now ?? clock.getTime(),
									)}
								</dd>
							</dl>
						)}
					</section>
					{run.artifacts.checkpoints.length > 0 && (
						<section>
							<h3 className="font-medium">
								<Trans>Checkpoints</Trans>
							</h3>
							<ul className="mt-2 divide-y divide-border">
								{run.artifacts.checkpoints.slice(0, 4).map((name) => (
									<li
										key={name}
										className="flex min-w-0 items-center gap-2 py-2 text-muted-foreground text-sm"
									>
										<LuPackage aria-hidden className="size-4 shrink-0" />
										<span className="truncate" title={name}>
											{name}
										</span>
									</li>
								))}
							</ul>
						</section>
					)}
				</div>
			</div>
		</section>
	);
}
