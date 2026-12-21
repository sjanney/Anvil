import { Trans } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import { LuArrowUpRight } from "react-icons/lu";
import type { TrainingRunRow } from "renderer/routes/_authenticated/_dashboard/training/components/TrainingRunsView/types";

interface RecentRunDurationsProps {
	runs: TrainingRunRow[];
	selectedRunId: string;
	onSelectRun: (id: string) => void;
	onCompare: (ids: string[]) => void;
}

export function RecentRunDurations({
	runs,
	selectedRunId,
	onSelectRun,
	onCompare,
}: RecentRunDurationsProps) {
	const durations = runs
		.flatMap((run) =>
			run.status === "succeeded" &&
			run.startedAt !== null &&
			run.finishedAt !== null &&
			run.finishedAt >= run.startedAt
				? [{ run, startedAt: run.startedAt, finishedAt: run.finishedAt }]
				: [],
		)
		.slice(0, 5);

	if (durations.length < 2) return null;

	const longest = Math.max(
		1,
		...durations.map(({ startedAt, finishedAt }) => finishedAt - startedAt),
	);

	return (
		<section>
			<div className="mb-2 flex flex-wrap items-center justify-between gap-2">
				<h3 className="font-medium">
					<Trans>Duration</Trans>
				</h3>
				<Button
					variant="ghost"
					size="sm"
					className="rounded-full"
					onClick={() => onCompare(durations.map(({ run }) => run.id))}
				>
					<Trans>Compare runs</Trans>
					<LuArrowUpRight aria-hidden className="size-3.5" />
				</Button>
			</div>
			<ul className="space-y-0.5">
				{durations.map(({ run, startedAt, finishedAt }) => (
					<li key={run.id}>
						<button
							type="button"
							aria-pressed={run.id === selectedRunId}
							onClick={() => onSelectRun(run.id)}
							className="grid w-full grid-cols-[minmax(5rem,1fr)_minmax(2rem,2fr)_auto] items-center gap-3 rounded-lg py-1.5 text-left text-muted-foreground text-sm hover:bg-muted/30 hover:text-foreground focus-visible:outline"
						>
							<span
								className={cn(
									"truncate",
									run.id === selectedRunId && "font-medium text-foreground",
								)}
								title={run.spec.name}
							>
								{run.spec.name}
							</span>
							<span aria-hidden className="h-2 rounded-full bg-muted/50">
								<span
									className={cn(
										"block h-full rounded-full",
										run.id === selectedRunId
											? "bg-[var(--anvil-ink-blue)]"
											: "bg-muted-foreground/50",
									)}
									style={{
										width: `${((finishedAt - startedAt) / longest) * 100}%`,
									}}
								/>
							</span>
							<span className="min-w-10 text-right tabular-nums">
								{formatElapsed(startedAt, finishedAt)}
							</span>
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}
