import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import { Link } from "@tanstack/react-router";
import { LuArrowRight, LuListOrdered } from "react-icons/lu";
import { AnvilRunStatusBadge } from "../../../../components/AnvilRunStatusBadge";
import type { TrainingRunRow } from "../../../components/TrainingRunsView/types";

export function ComputeQueue({
	runs,
	active,
	queued,
	isLoading,
	hasError,
}: {
	runs: TrainingRunRow[];
	active: number;
	queued: number;
	isLoading: boolean;
	hasError: boolean;
}) {
	const { formatNumber } = useFormat();
	const { t } = useLingui();
	const pending = runs
		.filter(
			({ status }) =>
				status === "running" || status === "canceling" || status === "queued",
		)
		.toSorted(
			(a, b) =>
				Number(a.status === "queued") - Number(b.status === "queued") ||
				a.createdAt - b.createdAt,
		);

	const recent = runs
		.filter(
			({ status }) =>
				status !== "running" && status !== "canceling" && status !== "queued",
		)
		.toSorted(
			(a, b) => (b.finishedAt ?? b.createdAt) - (a.finishedAt ?? a.createdAt),
		)
		.slice(0, 5);
	const groups = [
		{ label: t`Queue`, runs: pending, recent: false },
		{ label: t`Recent`, runs: recent, recent: true },
	];

	return (
		<section className="flex min-h-56 min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
			<header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
				<h2 className="flex items-center gap-2 font-medium text-lg">
					<LuListOrdered
						aria-hidden
						className="size-4 text-[var(--anvil-ink-blue)]"
					/>
					<Trans>Queue</Trans>
				</h2>
				<Button asChild variant="ghost" size="sm" className="rounded-full">
					<Link to="/training" search={{ status: "active" }}>
						<Trans>Training runs</Trans>
						<LuArrowRight aria-hidden className="size-3.5" />
					</Link>
				</Button>
			</header>
			<dl className="grid grid-cols-2 divide-x divide-border border-border border-y bg-background/60">
				<div className="px-4 py-3">
					<dt className="text-muted-foreground text-xs">
						<Trans>Running now</Trans>
					</dt>
					<dd className="font-medium text-2xl tabular-nums">
						{formatNumber(active)}
					</dd>
				</div>
				<div className="px-4 py-3">
					<dt className="text-muted-foreground text-xs">
						<Trans>Queued</Trans>
					</dt>
					<dd className="font-medium text-2xl tabular-nums">
						{formatNumber(queued)}
					</dd>
				</div>
			</dl>
			{!pending.length &&
				(isLoading ? (
					<Skeleton className="m-4 h-8" />
				) : (
					<div className="px-4 py-3 text-muted-foreground text-sm">
						{hasError ? (
							<Trans>Couldn't load training runs</Trans>
						) : active + queued === 0 ? (
							<Trans>Idle</Trans>
						) : null}
					</div>
				))}
			{groups
				.filter((group) => group.runs.length > 0)
				.map((group) => (
					<div
						key={group.label}
						className={group.recent ? "border-border border-t" : undefined}
					>
						{group.recent && (
							<h3 className="bg-background/60 px-4 py-2.5 font-medium text-sm">
								{group.label}
							</h3>
						)}
						<ul aria-label={group.label} className="divide-y divide-border">
							{group.runs.map((run) => (
								<li key={run.id}>
									<Link
										to="/training/$runId"
										params={{ runId: run.id }}
										className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-fill-hover"
									>
										<span className="min-w-0 truncate">{run.spec.name}</span>
										<AnvilRunStatusBadge
											status={run.status}
											className="shrink-0"
										/>
									</Link>
								</li>
							))}
						</ul>
					</div>
				))}
		</section>
	);
}
