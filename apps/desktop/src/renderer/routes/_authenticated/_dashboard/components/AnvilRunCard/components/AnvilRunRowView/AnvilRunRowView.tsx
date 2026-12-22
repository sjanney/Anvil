import type { RunSpec, RunStatus } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { LuChevronDown } from "react-icons/lu";
import { AnvilRunDelta } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunDelta";
import { AnvilRunStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunStatusBadge";
import {
	headlineMetric,
	metricFormat,
	metricLabel,
} from "renderer/routes/_authenticated/_dashboard/training/utils/runMetrics";

/** A run the agent only looked at: one line that opens the full card. */
export function AnvilRunRowView({
	run,
	metrics,
	previousBest,
	onExpand,
}: {
	run: { spec: RunSpec; status: RunStatus };
	metrics: Record<string, number> | null;
	previousBest: number | null;
	onExpand: () => void;
}) {
	const { formatNumber } = useFormat();
	const headline = headlineMetric(metrics);
	return (
		<button
			type="button"
			onClick={onExpand}
			aria-expanded={false}
			className="@container w-full min-w-0 rounded-lg border border-border bg-card px-3.5 py-2.5 text-left transition-colors hover:bg-fill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
		>
			<span className="flex min-w-0 items-center gap-3 text-sm">
				<span className="min-w-0 flex-1 truncate font-medium">
					{run.spec.name}
				</span>
				{headline && run.status === "succeeded" ? (
					<>
						<AnvilRunDelta
							metric={headline}
							previousBest={previousBest}
							className="hidden shrink-0 @min-[560px]:inline"
						/>
						<span className="hidden shrink-0 text-muted-foreground text-xs @min-[360px]:inline">
							{metricLabel(headline.key)}
						</span>
						<span className="shrink-0 font-medium tabular-nums">
							{formatNumber(
								headline.value,
								metricFormat(headline.key, headline.value),
							)}
						</span>
					</>
				) : (
					<AnvilRunStatusBadge status={run.status} className="shrink-0" />
				)}
				<LuChevronDown
					aria-hidden
					className="size-3.5 shrink-0 text-muted-foreground"
				/>
				<span className="sr-only">
					<Trans>Show details</Trans>
				</span>
			</span>
		</button>
	);
}
