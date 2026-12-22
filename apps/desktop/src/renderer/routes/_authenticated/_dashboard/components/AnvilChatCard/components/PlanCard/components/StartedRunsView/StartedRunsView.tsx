import type { RunSpec, RunStatus } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { LuTriangleAlert } from "react-icons/lu";
import { isActiveRun } from "../../../../../../training/utils/isActiveRun";
import {
	headlineMetric,
	metricFormat,
	metricLabel,
} from "../../../../../../training/utils/runMetrics";
import { AnvilRunStatusBadge } from "../../../../../AnvilRunStatusBadge";
import type { ChatCardChrome } from "../../../../types";
import { ChatCardFrame } from "../../../ChatCardFrame";

export function StartedRunsView({
	title,
	chrome,
	runs,
	hasNewCode,
	isCanceling,
	onCancel,
	onOpenRun,
	onCompare,
}: {
	title: string;
	chrome: ChatCardChrome;
	runs: readonly {
		id: string;
		spec: Pick<RunSpec, "name" | "seed">;
		status: RunStatus;
		artifacts: { metrics: Record<string, number> | null };
	}[];
	/** The code is not the code of the runs that these repeat. */
	hasNewCode: boolean;
	isCanceling: boolean;
	onCancel: () => void;
	onOpenRun: (runId: string) => void;
	onCompare: (runIds: string[]) => void;
}) {
	const { formatNumber } = useFormat();
	const done = runs.filter(({ status }) => status === "succeeded").length;
	return (
		<ChatCardFrame
			title={title}
			chrome={chrome}
			note={
				<Trans>
					{formatNumber(done)} of {formatNumber(runs.length)} runs completed
				</Trans>
			}
			actions={
				<>
					{runs.some(isActiveRun) && (
						<Button
							size="sm"
							variant="ghost"
							disabled={isCanceling}
							onClick={onCancel}
						>
							<Trans>Cancel all</Trans>
						</Button>
					)}
					{done > 0 && (
						<Button
							size="sm"
							variant="outline"
							onClick={() => onCompare(runs.map(({ id }) => id))}
						>
							<Trans>Compare</Trans>
						</Button>
					)}
				</>
			}
		>
			{hasNewCode && (
				<p className="flex items-start gap-2 border-border border-b px-3 py-2 text-muted-foreground text-xs">
					<LuTriangleAlert
						aria-hidden
						className="mt-0.5 size-3.5 shrink-0 text-warning"
					/>
					<Trans>
						The code changed after the earlier runs, so these results may not
						compare fairly.
					</Trans>
				</p>
			)}
			<ul className="divide-y divide-border">
				{runs.map((run) => {
					const result = headlineMetric(run.artifacts.metrics);
					return (
						<li key={run.id}>
							<button
								type="button"
								onClick={() => onOpenRun(run.id)}
								className="flex h-9 w-full min-w-0 items-center gap-3 px-3 text-left hover:bg-fill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
							>
								<span className="min-w-0 flex-1 truncate">{run.spec.name}</span>
								{run.spec.seed !== undefined && (
									<span className="shrink-0 text-muted-foreground text-xs">
										<Trans>Seed {formatNumber(run.spec.seed)}</Trans>
									</span>
								)}
								{run.status === "succeeded" && result ? (
									<span
										className="shrink-0 font-medium tabular-nums"
										title={metricLabel(result.key)}
									>
										{formatNumber(
											result.value,
											metricFormat(result.key, result.value),
										)}
									</span>
								) : (
									<AnvilRunStatusBadge status={run.status} />
								)}
							</button>
						</li>
					);
				})}
			</ul>
		</ChatCardFrame>
	);
}
