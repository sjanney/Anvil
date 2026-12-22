import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Link } from "@tanstack/react-router";
import { LuActivity, LuArrowRight } from "react-icons/lu";
import { AnvilRunStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunStatusBadge";
import { useTrainingRuns } from "renderer/routes/_authenticated/_dashboard/training/hooks/useTrainingRuns";

export function RecentRunLinks({ projectIds = [] }: { projectIds?: string[] }) {
	const { runs } = useTrainingRuns();
	const recent = runs
		.filter((run) => !projectIds.length || projectIds.includes(run.projectId))
		.toSorted((a, b) => b.createdAt - a.createdAt)
		.slice(0, 3);
	if (!recent.length) return null;

	return (
		<section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
			<header className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
				<h2 className="flex items-center gap-2 font-medium text-sm">
					<LuActivity
						aria-hidden
						className="size-4 text-[var(--anvil-ink-blue)]"
					/>
					<Trans context="training section">Runs</Trans>
				</h2>
				<Button asChild size="sm" variant="ghost" className="rounded-full">
					<Link
						to="/training"
						search={{
							projectId: projectIds.length === 1 ? projectIds[0] : undefined,
						}}
					>
						<Trans>View all</Trans>
						<LuArrowRight aria-hidden className="size-3.5" />
					</Link>
				</Button>
			</header>
			<ul className="divide-y divide-border border-border border-t">
				{recent.map((run) => (
					<li key={run.id}>
						<Link
							to="/training/$runId"
							params={{ runId: run.id }}
							className="flex min-w-0 items-center justify-between gap-3 px-3.5 py-2.5 text-sm hover:bg-fill-hover"
						>
							<span className="truncate">{run.spec.name}</span>
							<AnvilRunStatusBadge status={run.status} className="shrink-0" />
						</Link>
					</li>
				))}
			</ul>
		</section>
	);
}
