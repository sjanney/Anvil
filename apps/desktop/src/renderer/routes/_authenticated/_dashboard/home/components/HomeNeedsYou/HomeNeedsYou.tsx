import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import type { ReactNode } from "react";
import { LuWrench } from "react-icons/lu";
import type { TrainingRunRow } from "../../../training/components/TrainingRunsView/types";

/** What waits for a decision: plans to review and failures nothing has replaced. */
export function HomeNeedsYou({
	proposals,
	failures,
	projectNames,
	now,
	isAskingAgent,
	onFix,
	onOpenRun,
}: {
	proposals?: ReactNode;
	failures: TrainingRunRow[];
	projectNames: ReadonlyMap<string, string>;
	now: number;
	isAskingAgent: boolean;
	onFix: (run: TrainingRunRow) => void;
	onOpenRun: (runId: string) => void;
}) {
	const { formatRelativeTime } = useFormat();
	if (!proposals && failures.length === 0) return null;
	return (
		<section className="min-w-0 space-y-2.5">
			<h2 className="font-medium text-base">
				<Trans>Needs you</Trans>
			</h2>
			{proposals}
			{failures.length > 0 && (
				<ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
					{failures.map((run) => (
						<li
							key={run.id}
							className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
						>
							<div className="min-w-40 flex-1">
								<p className="truncate font-medium text-sm">{run.spec.name}</p>
								<p className="text-muted-foreground text-xs">
									<span className="text-destructive">
										<Trans>Failed</Trans>
									</span>{" "}
									{formatRelativeTime(run.finishedAt ?? run.createdAt, now)}
									{projectNames.has(run.projectId) &&
										` · ${projectNames.get(run.projectId)}`}
								</p>
							</div>
							<div className="flex items-center gap-1">
								<Button
									size="sm"
									variant="ghost"
									onClick={() => onOpenRun(run.id)}
								>
									<Trans>Open run</Trans>
								</Button>
								<Button
									size="sm"
									disabled={isAskingAgent}
									onClick={() => onFix(run)}
								>
									<LuWrench aria-hidden className="size-3.5" />
									<Trans>Fix and rerun</Trans>
								</Button>
							</div>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
