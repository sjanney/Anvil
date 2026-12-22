import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { LuArrowRight } from "react-icons/lu";
import { AnvilRunStatusBadge } from "../../../../components/AnvilRunStatusBadge";
import { AnvilRunWait } from "../../../../components/AnvilRunWait";
import type { RunWait } from "../../../../hooks/useRunWaits";
import type { TrainingRunRow } from "../../../components/TrainingRunsView/types";

const RECENT = 5;

export function ComputeQueue({
	runs,
	waits,
	waitAction,
	isLoading,
	hasError,
}: {
	runs: TrainingRunRow[];
	waits: ReadonlyMap<string, RunWait>;
	waitAction?: ReactNode;
	isLoading: boolean;
	hasError: boolean;
}) {
	const { t } = useLingui();
	const isPending = ({ status }: TrainingRunRow) =>
		status === "running" || status === "canceling" || status === "queued";
	const pending = runs
		.filter(isPending)
		.toSorted(
			(a, b) =>
				Number(a.status === "queued") - Number(b.status === "queued") ||
				a.createdAt - b.createdAt,
		);
	const recent = runs
		.filter((run) => !isPending(run))
		.toSorted(
			(a, b) => (b.finishedAt ?? b.createdAt) - (a.finishedAt ?? a.createdAt),
		)
		.slice(0, RECENT);
	const groups = [
		{ key: "queue", label: t`Running and queued`, runs: pending },
		{ key: "recent", label: t`Recent`, runs: recent },
	].filter((group) => group.runs.length > 0);

	return (
		<section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
			<header className="flex items-center justify-between gap-2 py-1.5 pr-2 pl-4">
				<h2 className="font-medium text-base">
					<Trans context="training section">Runs</Trans>
				</h2>
				<Button asChild variant="ghost" size="sm">
					<Link to="/training">
						<Trans>View all</Trans>
						<LuArrowRight aria-hidden className="size-3.5" />
					</Link>
				</Button>
			</header>
			{isLoading && !runs.length ? (
				<Skeleton className="m-4 h-8" />
			) : (
				pending.length === 0 && (
					<p className="border-border border-t px-4 py-3 text-muted-foreground text-sm">
						{hasError ? (
							<Trans>Couldn't load training runs</Trans>
						) : (
							<Trans>Nothing is running. This machine is free.</Trans>
						)}
					</p>
				)
			)}
			{groups.map((group) => (
				<div key={group.key} className="border-border border-t">
					<h3 className="px-4 pt-2.5 pb-1 text-muted-foreground text-xs">
						{group.label}
					</h3>
					<ul aria-label={group.label} className="divide-y divide-border">
						{group.runs.map((run) => (
							<li key={run.id} className="px-4 py-2 text-sm">
								<div className="flex items-center justify-between gap-3">
									<Link
										to="/training/$runId"
										params={{ runId: run.id }}
										className="min-w-0 truncate hover:underline"
									>
										{run.spec.name}
									</Link>
									<AnvilRunStatusBadge
										status={run.status}
										className="shrink-0"
									/>
								</div>
								{run.status === "queued" && (
									<div className="pt-1 text-muted-foreground text-xs">
										<AnvilRunWait
											wait={waits.get(run.id)}
											action={waitAction}
										/>
									</div>
								)}
							</li>
						))}
					</ul>
				</div>
			))}
		</section>
	);
}
